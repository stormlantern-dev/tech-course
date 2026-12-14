Welcome! This course runs the **real Rust toolchain** (`rustc` and `cargo`) inside a Linux that runs in your browser tab, compiled to WebAssembly. The editor holds your code; the terminal below it is a [Nushell](https://www.nushell.sh/) shell where you run `cargo`.

A Rust program starts in the function `main`:

```rust
fn main() {
    println!("Hello, world!");
}
```

- `fn` declares a function. `main` takes no arguments and returns nothing.
- `println!` prints a line. The `!` means it is a **macro**, not a function: it is expanded when the program compiles, which is how it can check its format string then.
- Statements end with a semicolon, and blocks are in braces.

Statements run from top to bottom, so two `println!` calls print two lines.

Next to `src/main.rs` is `Cargo.toml`. It makes this directory a **package**: a name (`hello`), a version, the Rust **edition** the code is written for, and the crates it depends on (none yet). `cargo` is Rust's build tool and works on the package in the current directory.

Run the program with the **Run** button, or type it in the terminal:

```
cargo run
```

`cargo run` compiles the program and runs it. The first build takes a few seconds: the compiler itself is running in your tab.

## Assignment

Change `main` so that the program prints exactly these two lines, one `println!` per line:

```
Hello, Rust!
I am learning Rust in my browser.
```

The editor saves by itself (or press Ctrl+S). Run it, then press **Check** (or type `check`).
