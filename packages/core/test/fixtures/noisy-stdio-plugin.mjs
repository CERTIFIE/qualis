// Test fixture: the INI plugin of stdio-plugin.mjs, after lines of JSON that are not messages (null, a number, a list).
process.stdout.write("null\n42\n[1]\n");
await import("./stdio-plugin.mjs");
