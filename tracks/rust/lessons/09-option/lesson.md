Rust has no `null`. A value that may be missing has the type `Option<T>`, an ordinary enum from the standard library:

```rust
enum Option<T> {
    None,
    Some(T),
}
```

`T` stands for any type: `Option<u32>` is either `Some(n)` with a `u32` in it, or `None`. You write `Some(3)` and `None` without `Option::`, because they are always in scope. An `Option<u32>` is not a `u32`: you cannot add one to it until you have looked inside and handled `None`. That is the point: the compiler makes you deal with the missing case, where Java would throw a `NullPointerException` at run time.

Look inside with `match`:

```rust
fn describe(age: Option<u32>) -> String {
    match age {
        Some(n) if n >= 18 => format!("adult, {n}"),
        Some(n) => format!("minor, {n}"),
        None => String::from("unknown"),
    }
}
```

When only one case matters, `if let` is shorter, and `let ... else` takes the value out or leaves the function:

```rust
if let Some(n) = age {
    println!("age {n}");
}

let Some(n) = age else {
    return 0; // the else block must leave: return, break, continue or panic
};
// n is a u32 from here on
```

Methods do the common cases in one call:

- `age.unwrap_or(0)`: the value, or `0` for `None`.
- `age.unwrap()`: the value, or a **panic** on `None`: the program stops with an error message. `age.expect("no age")` does the same with your message. Use them only when `None` would be a bug.
- `age.map(|n| n + 1)`: `Some(n + 1)`, or `None` stays `None`. `|n| n + 1` is a **closure**, a small function written in place; lesson 12 covers them.

Slices and `Vec`s have methods that return an `Option` instead of panicking like `v[i]` does:

```rust
let v = vec![10, 20, 30];
v.first()  // Some(&10)
v.last()   // Some(&30)
v.get(1)   // Some(&20)
v.get(7)   // None
```

They return `Option<&i32>`: a reference into the vector, not a copy. `.copied()` turns an `Option<&i32>` into an `Option<i32>` (for `Copy` types). `pop()` on a `Vec` (it needs `let mut v`) removes the last element and returns it, owned: `Option<i32>`.

**`?` on an `Option`.** Inside a function that returns an `Option`, `x?` gives you the value in `Some`, and on `None` it returns `None` from the whole function at once:

```rust
fn first_doubled(v: &[i32]) -> Option<i32> {
    let first = v.first()?; // a &i32, or the function returns None
    Some(*first * 2)
}
```

`?` only works in a function whose return type can carry the `None` back, such as `Option<...>`; in a function returning `i32` it does not compile.

## Assignment

In `src/lib.rs`:

- `oldest(ages: &[u32]) -> Option<u32>` returns the highest age, or `None` when the slice is empty. Use a `for` loop.
- `divide(a: i32, b: i32) -> Option<i32>` returns `Some(a / b)` (integer division), or `None` when `b` is 0.
- `second(values: &[i32]) -> Option<i32>` returns the second value, or `None` when there are fewer than two. Use `get` and `copied`.
- `first_plus_last(values: &[i32]) -> Option<i32>` returns the first value plus the last one, or `None` for an empty slice. Use `?` on `first()` and `last()`. With one value, it is both the first and the last: `[5]` gives `Some(10)`.
