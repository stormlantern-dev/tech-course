Rust's standard library is small on purpose. Much of what other languages ship with comes from **crates**, Rust's packages, usually from [crates.io](https://crates.io). Random numbers are one of them: they come from the `rand` crate.

A package lists its dependencies in `Cargo.toml`:

```
[dependencies]
rand = "0.10"
```

`"0.10"` means any version that is compatible with 0.10: at least 0.10.0 and below 0.11. (`cargo add` writes the exact version it picked, such as `"0.10.0"`, which means the same.) Cargo picks one, downloads it and the crates it depends on in turn, and records the exact versions in `Cargo.lock`, so the next build uses the same ones. `cargo add rand` edits `Cargo.toml` for you.

This course has no network: the crates the lessons need (`rand`, `serde`, `serde_json` and their own dependencies) are already in the system, and cargo takes them from there. Any other crate gives an error.

A crate's items are reached through its name, as a **path**, just like your own modules in lesson 15: `rand::random_range(1..=6)`. The argument is a range like the ones you loop over since lesson 3; `1..=6` includes 6. `random_range` is generic over the number type: here it returns whatever your function's return type asks for, a `u8`. To write a path once, `use` it at the top of the file: after `use rand::random_range;` you can write `random_range(1..=6)`.

This package has both a library (`src/lib.rs`) and a program (`src/main.rs`). The program is a crate of its own that uses the library through the package's name: `dice::roll_many(5)`. `cargo run` rolls some dice, and the checker tests the library.

## Assignment

- Add the `rand` crate to this package.
- In `src/lib.rs`, `roll_die() -> u8` returns a random number from 1 to 6, each as likely.
- `roll_many(n: usize) -> Vec<u8>` returns `n` such rolls.

Then try `cargo run` a few times.
