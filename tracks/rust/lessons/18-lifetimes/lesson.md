A reference must never outlive the value it points to. Inside one function the compiler checks that by itself. Across a function call it only sees the signature, so when a function returns a reference, the signature must say **which argument it borrows from**. This does not compile:

```rust
fn longer(a: &str, b: &str) -> &str {
    if a.len() >= b.len() { a } else { b }
}
// error[E0106]: missing lifetime specifier
```

The result comes from `a` or from `b`, and a caller needs to know how long it may keep it. You say so with a **lifetime parameter**, written `'a` and declared in angle brackets like a type parameter:

```rust
fn longer<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}
```

`'a` is not a duration you choose. It says: the result is valid for as long as both arguments are. The caller's code is then checked against that:

```rust
let a = String::from("a long text");
let result;
{
    let b = String::from("short");
    result = longer(&a, &b);
} // b is dropped here
println!("{result}"); // error: `b` does not live long enough
```

Lifetimes change no behaviour and cost nothing at run time; they only let the compiler reject code that could read freed memory.

Most functions need no `'a`, because of three **elision rules**:

1. Every reference parameter gets a lifetime of its own.
2. If there is exactly one input lifetime, every output reference gets it: `fn first_word(s: &str) -> &str` returns part of `s`.
3. If one parameter is `&self` or `&mut self`, output references get the lifetime of `self`.

Only when these rules leave the output's source open, as with two `&str` parameters, do you write lifetimes yourself.

A **struct can hold a reference** if it names the lifetime. The struct then may not outlive what it borrows, and its `impl` declares the lifetime as `impl<T>` declares a type:

```rust
pub struct Line<'a> {
    text: &'a str,
}

impl<'a> Line<'a> {
    pub fn new(text: &'a str) -> Self {
        Line { text }
    }
    pub fn trimmed(&self) -> &'a str {
        self.text.trim()
    }
}
```

Note the return type `&'a str`, not `&str`. By rule 3, `&str` would borrow from the `Line` itself, so the result could not be used once the `Line` is dropped. With `&'a str` it borrows from the original text, and can outlive the `Line`.

`'static` is the lifetime of the whole program. String literals are `&'static str`: they are stored in the program itself, so you can return one from anywhere (you did that in lesson 8).

You cannot return a reference to something the function creates: a local `String` is dropped when the function returns. When the result is new text, return an owned `String`:

```rust
fn greeting(name: &str) -> String {
    format!("Hello, {name}!")
}
```

That is often simpler than fighting the borrow checker: return a reference when the result is part of an argument, and a `String` when you build it.

## Assignment

In `src/lib.rs`:

- `longest(a, b)` returns the longer of two string slices, by length in bytes, and `a` when they are equally long.
- `split_name(full: &str) -> (&str, &str)` returns the first word (up to the first space) and the rest, both without spaces around them: `"Ada King Lovelace"` gives `("Ada", "King Lovelace")`, `"Linus"` gives `("Linus", "")`, and an empty or all-space text gives `("", "")`. Its signature has no `'a`: which elision rule makes that work?
- `Words::new(text)` keeps a reference to `text`, and `longest_word(&self) -> &'a str` returns its longest whitespace-separated word (the first one on a tie), or `""` when there are none. The word must still be usable after the `Words` is dropped.
