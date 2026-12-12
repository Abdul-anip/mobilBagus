<?php

namespace App\Enums;

enum PaymentMethod: string
{
    case Cash = 'Cash';
    case Kredit = 'Kredit';
    case TukarTambah = 'Tukar Tambah';
}
