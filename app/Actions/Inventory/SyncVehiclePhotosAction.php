<?php

namespace App\Actions\Inventory;

use App\Models\Vehicle;
use App\Models\VehiclePhoto;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Throwable;

class SyncVehiclePhotosAction
{
    public const MAX_PHOTOS = 20;

    /**
     * Synchronize a vehicle's photos atomically with the public storage disk.
     *
     * @param  array<int, int|string>  $keptPhotoIds
     * @param  array<int, UploadedFile>  $newFiles
     */
    public function execute(
        Vehicle $vehicle,
        array $keptPhotoIds,
        array $newFiles,
        ?string $primaryKey = null,
    ): void {
        $normalizedKeptIds = array_values(array_unique(array_filter(
            array_map('intval', $keptPhotoIds),
            static fn (int $id): bool => $id > 0,
        )));

        $validNewFiles = array_values(array_filter(
            $newFiles,
            static fn (mixed $file): bool => $file instanceof UploadedFile,
        ));

        if (count($normalizedKeptIds) + count($validNewFiles) > self::MAX_PHOTOS) {
            throw ValidationException::withMessages([
                'new_photos' => 'Total foto per unit maksimal '.self::MAX_PHOTOS.' foto.',
            ]);
        }

        /** @var array<int, string> $storedPaths */
        $storedPaths = [];

        try {
            foreach ($validNewFiles as $file) {
                $path = $file->store("vehicles/{$vehicle->id}", 'public');

                if ($path === false) {
                    throw new \RuntimeException('Gagal menyimpan file foto kendaraan ke storage.');
                }

                $storedPaths[] = $path;
            }

            DB::transaction(function () use ($vehicle, $normalizedKeptIds, $storedPaths, $primaryKey): void {
                $existingPhotos = $vehicle->photos()
                    ->orderBy('sort_order')
                    ->orderBy('id')
                    ->get();

                $existingById = $existingPhotos->keyBy('id');

                $keptPhotos = collect($normalizedKeptIds)
                    ->map(static fn (int $id): ?VehiclePhoto => $existingById->get($id))
                    ->filter()
                    ->values();

                $keptIdSet = $keptPhotos->pluck('id')->all();

                $removedPhotos = $existingPhotos
                    ->reject(static fn (VehiclePhoto $photo): bool => in_array($photo->id, $keptIdSet, true))
                    ->values();

                $removedPaths = $removedPhotos
                    ->pluck('path')
                    ->filter(static fn (string $path): bool => self::isLocalStoragePath($path))
                    ->values()
                    ->all();

                if ($removedPhotos->isNotEmpty()) {
                    VehiclePhoto::whereIn('id', $removedPhotos->pluck('id'))->delete();
                }

                /** @var array<int, array{key: string, photo: VehiclePhoto}> $orderedItems */
                $orderedItems = [];

                foreach ($keptPhotos as $photo) {
                    $orderedItems[] = [
                        'key' => "existing:{$photo->id}",
                        'photo' => $photo,
                    ];
                }

                foreach ($storedPaths as $idx => $path) {
                    $created = VehiclePhoto::create([
                        'vehicle_id' => $vehicle->id,
                        'path' => $path,
                        'sort_order' => count($orderedItems),
                    ]);

                    $orderedItems[] = [
                        'key' => "new:{$idx}",
                        'photo' => $created,
                    ];
                }

                if ($primaryKey !== null && $primaryKey !== '' && count($orderedItems) > 1) {
                    $primaryIdx = null;
                    foreach ($orderedItems as $idx => $entry) {
                        if ($entry['key'] === $primaryKey) {
                            $primaryIdx = $idx;
                            break;
                        }
                    }

                    if ($primaryIdx !== null && $primaryIdx > 0) {
                        $primaryEntry = $orderedItems[$primaryIdx];
                        array_splice($orderedItems, $primaryIdx, 1);
                        array_unshift($orderedItems, $primaryEntry);
                    }
                }

                foreach ($orderedItems as $sortOrder => $entry) {
                    if ($entry['photo']->sort_order !== $sortOrder) {
                        $entry['photo']->update(['sort_order' => $sortOrder]);
                    }
                }

                if ($removedPaths !== []) {
                    DB::afterCommit(static function () use ($removedPaths): void {
                        Storage::disk('public')->delete($removedPaths);
                    });
                }
            });
        } catch (Throwable $e) {
            if ($storedPaths !== []) {
                Storage::disk('public')->delete($storedPaths);
            }

            throw $e;
        }
    }

    private static function isLocalStoragePath(string $path): bool
    {
        if ($path === '' || str_starts_with($path, '/') || str_starts_with($path, 'http://') || str_starts_with($path, 'https://')) {
            return false;
        }

        return true;
    }
}
