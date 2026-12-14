Every value in Rust has one **owner**, the variable that holds it. When the owner goes out of scope, the value is dropped (its memory freed). There is no garbage collector, and no `free` to forget.

Assigning a `String` to another variable, or passing it to a function, **moves** it: the new owner has it, and the old name can no longer be used.

```rust
let a = String::from("hi");
let b = a;          // a moved into b
// println!("{a}"); // does not compile: a was moved
```

(Small values such as numbers are copied instead: they are `Copy`.)

Usually a function only needs to look at a value. Then it **borrows** it, with a reference: `&String` or, better, `&str`, which accepts both a `String` and a literal. The caller keeps ownership.

```rust
fn shout(s: &str) -> String {
    s.to_uppercase() + "!"
}
let name = String::from("ada");
let loud = shout(&name); // borrowed; name is still usable
```

A **mutable reference**, `&mut`, lets a function change what it borrows. While it exists there may be no other reference to the same value: that rule is what keeps Rust programs free of data races.

```rust
fn add_one(n: &mut i32) {
    *n += 1;
}
```

A **slice** borrows part of a sequence: `&[String]` is a view of some `String`s in a row, such as a `Vec<String>`, and `&str` is a slice of text. A function can return a slice of what it borrowed, as long as it does not outlive it.

## Assignment

In `src/lib.rs`:

- `first_word(s: &str) -> &str` returns the first word of `s` (words are separated by whitespace), or `""` for an empty string. `first_word("hello world")` is `"hello"`.
- `greet_all(names: &[String]) -> Vec<String>` returns `"Hello, <name>!"` for each name, in order, without taking the names away from the caller.
- `add_suffix(word: &mut String, suffix: &str)` appends `suffix` to `word` in place.
- `total_length(words: &[String]) -> usize` returns the sum of the words' lengths in bytes.
