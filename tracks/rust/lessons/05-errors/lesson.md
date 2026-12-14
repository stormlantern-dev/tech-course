Rust has no `null` and no exceptions. A value that may be missing is an `Option<T>`: either `Some(value)` or `None`. An operation that can fail returns a `Result<T, E>`: either `Ok(value)` or `Err(error)`. Both are ordinary enums, so you handle them with `match`, or with their methods:

```rust
let first = vec![3, 1, 2].first().copied(); // Some(3)
let n = first.unwrap_or(0);                 // 3, or 0 for None
let parsed: Result<i32, _> = "42".parse();  // Ok(42)
let bad: Result<i32, _> = "4x".parse();     // Err(ParseIntError)
```

`.map_err(...)` turns one kind of error into another, for example into a message of your own:

```rust
let n: u32 = s.parse().map_err(|_| format!("not a number: {s}"))?;
```

The `?` at the end is the important part. On `Ok(v)` it gives you `v`; on `Err(e)` it **returns** `Err(e)` from the current function at once. That keeps the happy path straight, and the function's return type, `Result<..., String>` here, shows that it can fail.

`|_| ...` is a **closure**: a small function written in place. `|x| x + 1` takes `x` and returns `x + 1`; `_` ignores its argument.

`.unwrap()` takes the value out of a `Some` or `Ok` and stops the program on `None` or `Err`. It is fine in tests and quick experiments; in a library, return the error instead.

## Assignment

In `src/lib.rs`:

- `parse_age(s: &str) -> Result<u32, String>` parses an age, ignoring spaces around it. Text that is not a number gives `Err("not a number: <s>")` (with `s` as it was given), and an age over 150 gives `Err("too old: <n>")`.
- `oldest(ages: &[u32]) -> Option<u32>` returns the highest age, or `None` for an empty list.
- `total_age(list: &[&str]) -> Result<u32, String>` parses every entry with `parse_age` and returns the sum, or the first error. Use `?`.
