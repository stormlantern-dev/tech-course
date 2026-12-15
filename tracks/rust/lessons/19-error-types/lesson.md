A `String` error is easy to make but hard to use: a caller cannot tell one failure from another without comparing text. In a library, the usual error type is an **enum** with one variant per way things can go wrong, carrying the details:

```rust
use std::num::ParseIntError;

#[derive(Debug, PartialEq)]
pub enum AgeError {
    Empty,
    TooOld(u32),
    NotANumber(ParseIntError),
}
```

`ParseIntError` is what `parse` returns when text is not an integer of the type you asked for. Keeping it inside the variant, instead of a message, keeps everything the caller might want to know.

A caller matches on the variants. To show an error to a person, the type also implements `Display`, with a message per variant:

```rust
use std::fmt;

impl fmt::Display for AgeError {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            AgeError::Empty => write!(f, "no age given"),
            AgeError::TooOld(n) => write!(f, "too old: {n}"),
            AgeError::NotANumber(e) => write!(f, "not a number: {e}"),
        }
    }
}
```

`{e}` uses `ParseIntError`'s own `Display`, e.g. `invalid digit found in string`.

Then implement the standard **`std::error::Error`** trait. It marks the type as an error that other code can handle in general. It requires `Debug` and `Display`, and all its methods have defaults, so the `impl` is empty:

```rust
impl std::error::Error for AgeError {}
```

Lesson 11 said that `?` returns `Err(From::from(e))`. That `From::from` is a conversion: with an `impl From<ParseIntError> for AgeError`, a `?` on a `Result<_, ParseIntError>` inside a function that returns `Result<_, AgeError>` wraps the error for you:

```rust
impl From<ParseIntError> for AgeError {
    fn from(e: ParseIntError) -> Self {
        AgeError::NotANumber(e)
    }
}

fn parse_age(s: &str) -> Result<u32, AgeError> {
    let n: u32 = s.trim().parse()?; // ParseIntError becomes AgeError
    if n > 150 {
        return Err(AgeError::TooOld(n));
    }
    Ok(n)
}
```

Without that `impl`, the `?` does not compile: the compiler does not know how to turn one error type into the other.

When a function can fail in several unrelated ways and its callers only report the error, use **`Box<dyn Error>`**: a trait object that holds any error type. The standard library has a `From` that boxes any type implementing `Error`, so `?` works on all of them:

```rust
use std::error::Error;

fn total(text: &str) -> Result<u32, Box<dyn Error>> {
    let mut sum = 0;
    for line in text.lines() {
        sum += parse_age(line)?; // AgeError goes into the box
    }
    Ok(sum)
}
```

`text.lines()` iterates over the lines of a text, without their line endings. The cost of a box is that the caller can no longer `match` on the variants; it can still print the error with `{}` or `to_string()`.

`main` can return a `Result` too. Then `?` works in `main`, and an `Err` ends the program with the error's `Debug` form and a non-zero exit code:

```rust
fn main() -> Result<(), Box<dyn Error>> {
    let n = total("7\n12")?;
    println!("{n}");
    Ok(())
}
```

## Assignment

In `src/lib.rs`, `ConfigError` is given. Write:

- `Display` for `ConfigError`: `missing '=' in: <line>`, `empty key`, and `not a number: <the ParseIntError's message>`.
- `std::error::Error` for `ConfigError`, where the comment says so.
- `From<ParseIntError>` for `ConfigError`, giving `BadNumber`.
- `parse_setting(line: &str) -> Result<(String, u32), ConfigError>`: `"port = 8080"` gives `("port", 8080)`. Key and value lose the spaces around them. A line without `=` gives `MissingEquals` with the line as it was given, an empty key gives `EmptyKey`, and a value that is not a `u32` gives `BadNumber`; use `?` on `parse` for that one.
- `sum_settings(text: &str) -> Result<u32, Box<dyn Error>>`: the sum of the values on all lines, skipping lines that are empty or only spaces, or the first error.
