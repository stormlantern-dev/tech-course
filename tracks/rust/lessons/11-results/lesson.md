Rust has no exceptions. An operation that can fail returns a `Result<T, E>`, an enum like `Option`:

```rust
enum Result<T, E> {
    Ok(T),
    Err(E),
}
```

`Ok` holds the value, `Err` the error, and the type says that the function can fail. Turning text into a number is the classic case. `parse` can produce many types, so you say which one, with a type annotation or with the **turbofish** `::<>`:

```rust
let a: Result<u32, _> = "42".parse();  // Ok(42)
let b = "4x".parse::<u32>();           // Err(ParseIntError { .. })
```

(`_` lets the compiler fill in the error type: `std::num::ParseIntError`.) You handle a `Result` with `match`, as any enum:

```rust
match "42".parse::<u32>() {
    Ok(n) => println!("got {n}"),
    Err(e) => println!("bad number: {e}"),
}
```

A function that can fail but has no value to give back returns `Result<(), E>`, and ends with `Ok(())`: success, carrying the unit value `()` (lesson 3).

`r.is_ok()` and `r.is_err()` only ask which one it is. `unwrap()` takes the value out of an `Ok`, and `expect("msg")` does the same with your message; both **panic** on an `Err`.

**Panics.** A panic stops the program (more precisely, the current thread) with a message such as `called Result::unwrap() on an Err value`. Indexing out of range, `unwrap()` on `None`, and integer division by zero all panic. A panic is for bugs: a state your code promises cannot happen. That makes `unwrap` and `expect` fine in tests, in quick experiments, and where you have just checked; for input that may simply be wrong, return a `Result` and let the caller decide.

**Errors as text.** The simplest error type is a `String` with a message. `map_err` changes the error inside an `Err` and leaves an `Ok` alone:

```rust
let r: Result<u32, String> = s.parse().map_err(|_| format!("not a number: {s}"));
```

`|_| format!(...)` is a **closure**, a function written in place: it takes the `ParseIntError` (the `_` ignores it) and returns the message. Lesson 12 covers closures.

**`?`.** In a function that returns a `Result`, `r?` gives you the value in an `Ok`. On an `Err(e)` it returns `Err(From::from(e))` from the function at once: the error is converted to the function's error type, through the `From` trait. From `String` to `String` that conversion does nothing. From `ParseIntError` to `String` there is none, so `s.parse::<u32>()?` in a function returning `Result<u32, String>` does not compile; add `map_err` first. (Lesson 19 writes `From` conversions for its own error type.)

```rust
fn double(s: &str) -> Result<u32, String> {
    let n: u32 = s.parse().map_err(|_| format!("not a number: {s}"))?;
    Ok(n * 2)
}
```

**From `Option` to `Result`.** `?` on an `Option` only works in a function that returns an `Option`. To use one in a function that returns a `Result`, give the `None` case an error: `opt.ok_or(err)` turns `Some(v)` into `Ok(v)` and `None` into `Err(err)`. `ok_or_else(|| ...)` takes a closure instead, and only runs it, building the error, when the value is `None`.

```rust
let (key, value) = line.split_once('=').ok_or(format!("no '=' in {line}"))?;
```

## Assignment

In `src/lib.rs`:

- `parse_age(s: &str) -> Result<u32, String>` parses an age, ignoring whitespace around it. Text that is not a number gives `Err("not a number: <s>")`, with `s` as it was given, and an age over 150 gives `Err("too old: <n>")`.
- `total_age(list: &[&str]) -> Result<u32, String>` parses every entry with `parse_age` and returns the sum, or the first error. Use `?`.
- `parse_point(s: &str) -> Result<(i32, i32), String>` parses a point such as `"3,4"` into `(3, 4)`. Split at the first comma; no comma gives `Err("missing comma: <s>")`. Each part is trimmed and parsed as an `i32`; a part that is not a number gives `Err("not a number: <part>")`, with the trimmed part, so `"3, y"` gives `"not a number: y"` and `"1,2,3"` gives `"not a number: 2,3"`.
