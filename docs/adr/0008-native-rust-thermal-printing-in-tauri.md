# Native Rust ESC/POS Thermal Printing in Tauri

We will drive receipt printing and cash drawer kickout in the desktop POS via native Rust plugins inside Tauri (`serialport` and raw TCP sockets). This bypasses the operating system and browser print preview modals, outputting raw ESC/POS byte streams directly to USB, Serial, and Network printers in milliseconds.
