<?php
/**
 * توابع تبدیل تاریخ میلادی به هجری شمسی (خورشیدی) و ارقام فارسی
 */

date_default_timezone_set('Asia/Tehran');

/**
 * تبدیل اعداد انگلیسی به فارسی
 */
function to_persian_digits(string|int|float $input): string
{
    $en = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    $fa = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return str_replace($en, $fa, (string)$input);
}

/**
 * تبدیل اعداد فارسی و عربی به انگلیسی
 */
function to_english_digits(string $input): string
{
    $fa = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹', '٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    $en = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
    return str_replace($fa, $en, $input);
}

/**
 * تبدیل تاریخ میلادی به هجری شمسی
 * @return array{0:int, 1:int, 2:int} [year, month, day]
 */
function gregorian_to_jalali(int $gy, int $gm, int $gd): array
{
    $g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    $gy2 = ($gm > 2) ? ($gy + 1) : $gy;
    $days = 355666 + (365 * $gy)
        + intdiv($gy2 + 3, 4)
        - intdiv($gy2 + 99, 100)
        + intdiv($gy2 + 399, 400)
        + $gd
        + $g_d_m[$gm - 1];

    $jy = -1595 + (33 * intdiv($days, 12053));
    $days %= 12053;
    $jy += 4 * intdiv($days, 1461);
    $days %= 1461;

    if ($days > 365) {
        $jy += intdiv($days - 1, 365);
        $days = ($days - 1) % 365;
    }

    if ($days < 186) {
        $jm = 1 + intdiv($days, 31);
        $jd = 1 + ($days % 31);
    } else {
        $jm = 7 + intdiv($days - 186, 30);
        $jd = 1 + (($days - 186) % 30);
    }

    return [$jy, $jm, $jd];
}

/**
 * نام ماه‌های هجری شمسی
 */
function jalali_month_name(int $month): string
{
    $months = [
        1 => 'فروردین',
        2 => 'اردیبهشت',
        3 => 'خرداد',
        4 => 'تیر',
        5 => 'مرداد',
        6 => 'شهریور',
        7 => 'مهر',
        8 => 'آبان',
        9 => 'آذر',
        10 => 'دی',
        11 => 'بهمن',
        12 => 'اسفند',
    ];
    return $months[$month] ?? '';
}

/**
 * نام روز هفته به فارسی بر اساس شماره روز میلادی PHP date('w')
 */
function jalali_weekday_name(int $w): string
{
    $weekdays = [
        0 => 'یکشنبه',
        1 => 'دوشنبه',
        2 => 'سه‌شنبه',
        3 => 'چهارشنبه',
        4 => 'پنج‌شنبه',
        5 => 'جمعه',
        6 => 'شنبه',
    ];
    return $weekdays[$w] ?? '';
}

/**
 * تاریخ کامل امروز به صورت هجری شمسی (مثال: یکشنبه ۸ آذر ۱۴۰۵)
 */
function jalali_today_long(?int $timestamp = null): string
{
    $ts = $timestamp ?? time();
    $gy = (int)date('Y', $ts);
    $gm = (int)date('n', $ts);
    $gd = (int)date('j', $ts);
    $w  = (int)date('w', $ts);

    [$jy, $jm, $jd] = gregorian_to_jalali($gy, $gm, $gd);
    $str = jalali_weekday_name($w) . ' ' . $jd . ' ' . jalali_month_name($jm) . ' ' . $jy;
    return to_persian_digits($str);
}

/**
 * تاریخ عددی امروز به صورت هجری شمسی (مثال: ۱۴۰۵/۰۹/۰۸)
 */
function jalali_today_numeric(?int $timestamp = null): string
{
    $ts = $timestamp ?? time();
    [$jy, $jm, $jd] = gregorian_to_jalali((int)date('Y', $ts), (int)date('n', $ts), (int)date('j', $ts));
    $formatted = sprintf('%04d/%02d/%02d', $jy, $jm, $jd);
    return to_persian_digits($formatted);
}

/**
 * تبدیل رشته تاریخ دیتابیس (YYYY-MM-DD HH:MM:SS) به تاریخ هجری شمسی خوانا
 */
function format_jalali_datetime(?string $datetime, bool $includeTime = true): string
{
    if (!$datetime) {
        return jalali_today_numeric();
    }
    $ts = strtotime($datetime);
    if ($ts === false) {
        return to_persian_digits($datetime);
    }
    [$jy, $jm, $jd] = gregorian_to_jalali((int)date('Y', $ts), (int)date('n', $ts), (int)date('j', $ts));
    $datePart = sprintf('%04d/%02d/%02d', $jy, $jm, $jd);
    if ($includeTime) {
        $timePart = date('H:i', $ts);
        return to_persian_digits($datePart . ' ساعت ' . $timePart);
    }
    return to_persian_digits($datePart);
}
