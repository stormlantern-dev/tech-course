Variables are declared with `let`. They are **immutable** unless you say otherwise with `mut`:

```rust
let count = 3;          // the type is inferred: i32
let name: &str = "Ada"; // or written out
let mut total = 0;
total += count;         // fine: total is mut
// count += 1;          // does not compile: count is immutable
```

Rust is **statically typed**. The number types say their size: `i32` and `i64` (signed), `u8` and `u32` (unsigned), `f64` (floating point), plus `usize` for sizes and indexes. Rust never converts between them on its own: mixing `i32` and `f64` is a compile error, and `as` converts explicitly:

```rust
let n: i32 = 3;
let half = n as f64 / 2.0; // 1.5
```

Functions name their parameters' types and, after `->`, the type they return. The **last expression** of a block is its value, so a function often has no `return`: note the missing semicolon.

```rust
fn double(x: i32) -> i32 {
    x * 2
}
```

A **constant** is declared with `const`, always with its type, and its name is in capitals: `const MAX_POINTS: u32 = 100_000;`.

Text comes in two forms. A string literal like `"Ada"` is a `&str`: a borrowed view of text. A `String` owns its text and can grow. `format!` works like `println!` but returns a `String`, and can name variables inside the braces:

```rust
let age = 36;
let s = format!("{name} is {age}"); // "Ada is 36"
```

This lesson is a **library** (`src/lib.rs`), not a program: there is no `main` to run. The checker calls your functions the way tests do. `cargo build` shows whether it compiles. `pub` makes a function visible outside the file, to the tests.

## Assignment

In `src/lib.rs`:

- `celsius_to_fahrenheit(c: i32) -> f64` returns the temperature in Fahrenheit (`F = C × 9/5 + 32`). `celsius_to_fahrenheit(21)` is `69.8`.
- `describe(name: &str, age: u32) -> String` returns e.g. `"Ada is 36 years old"`.
- The constant `BOILING_POINT_C` is `0` in the starter. Make it `100`.

The starter's functions call `todo!()`, a macro that stops the program with "not yet implemented". It lets code compile before it is written.
