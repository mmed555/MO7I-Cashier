<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

$frontendLogin = rtrim((string) env('FRONTEND_URL', 'http://localhost:3000'), '/') . '/login';

Route::get('/login', function () use ($frontendLogin) {
    return redirect()->away($frontendLogin);
})->name('login');

Route::get('/register', function () use ($frontendLogin) {
    return redirect()->away(str_replace('/login', '/register', $frontendLogin));
})->name('register');
