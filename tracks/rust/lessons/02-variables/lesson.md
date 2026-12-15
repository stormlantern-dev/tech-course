Variables are declared with `let`. They are **immutable** unless you say otherwise with `mut`:

```rust
let count = 3;          // the type is inferred: i32
let ratio: f64 = 0.5;   // or written out
let mut total = 0;
total += count;         // fine: total is mut
// count += 1;          // does not compile: count is immutable
```

A new `let` with the same name **shadows** the old variable: it is a new variable, and may have a different type. `let n = n * 2;` is common for "the same thing, one step further".

Rust is **statically typed**. The number types say their size: `i32` and `i64` (signed), `u8`, `u32` and `u64` (unsigned), `usize` (unsigned, for sizes and indexes), and `f64` (floating point). `bool` is `true` or `false`. Arithmetic is `+ - * / %`, also as `+=`, `-=` and so on. Three things differ from what you may be used to:

- Integer division **truncates** toward zero: `7 / 2` is `3`, and `-7 / 2` is `-3`. `%` is the remainder: `7 % 2` is `1`.
- Rust never converts between number types on its own. `2` is an integer literal, so `let x: f64 = 2;` does not compile: write `2.0`. Mixing an `i32` and an `f64` in one expression is a compile error too.
- `as` converts explicitly, and does not check. Between integers it keeps the low bits: if `big` is an `i32` holding `300`, then `big as u8` is `44`. From a float to an integer it drops the fraction: `2.9 as i32` is `2`.

```rust
let n: i32 = 3;
let half = n as f64 / 2.0; // 1.5; n / 2 would be 1
```

Functions name their parameters' types and, after `->`, the type they return. The **last expression** of a block, without a semicolon, is its value, so a function often has no `return`:

```rust
fn double(x: i32) -> i32 {
    x * 2
}
```

A **constant** is declared with `const`, always with its type, and its name is in capitals: `const MAX_POINTS: u32 = 100_000;`.

`//` starts a comment. `///` is a **doc comment**: it documents the item below it, and tools such as `cargo doc` and your editor show it.

Text comes in two forms. A string literal like `"Ada"` is a `&str`, a borrowed view of text; a `String` owns its text. Lesson 10 covers the difference. `format!` works like `println!` but returns a `String`. Inside the braces you can put a variable's **name**, and only a name: `{age}` works, `{age + 1}` and `{p.x}` do not. For an expression, write empty braces and pass it after the string:

```rust
let name = "Ada";
let age = 36;
let s = format!("{name} is {age}");        // "Ada is 36"
let t = format!("{} next year", age + 1);  // "37 next year"
```

This lesson is a **library**: `src/lib.rs` instead of `src/main.rs`, and no `main`. `cargo build` compiles it. The checker's tests are a separate crate that uses yours, so what they call must be `pub`: visible outside the crate. Without `pub`, an item is private to its module.

The starter's functions call `todo!()`, a macro that stops the program with "not yet implemented" when it runs. It lets the code compile before it is written. `cargo build` warns about an **unused variable** for each parameter a stub ignores; the warnings go away once your code uses the parameters.

## Assignment

In `src/lib.rs`:

- `celsius_to_fahrenheit(c: i32) -> f64` returns the temperature in Fahrenheit (`F = C × 9/5 + 32`). `celsius_to_fahrenheit(21)` is `69.8`. Watch out for integer division.
- `describe(name: &str, age: u32) -> String` returns e.g. `"Ada is 36 years old"`.
- The constant `BOILING_POINT_C` is `0` in the starter. Make it `100`.
