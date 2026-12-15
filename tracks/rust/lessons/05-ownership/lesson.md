Every value in Rust has one **owner**: the variable that holds it. When the owner goes out of scope, at the end of its block, the value is **dropped** and its memory freed. There is no garbage collector, and no `free` to forget.

A `String` owns text on the heap. Make one from a literal with `String::from("hi")` or `"hi".to_string()`. Assigning a `String` to another variable, or passing it to a function, **moves** it: the new owner has it, and the old name can no longer be used. Only one owner ever frees the memory.

```rust
let a = String::from("hi");
let b = a;          // a moved into b
// println!("{a}"); // does not compile: a was moved
let c = b.clone();  // a second, independent String
```

`.clone()` makes a deep copy, so both stay usable. Rust never clones by itself; the call shows where copying costs.

Some types are **`Copy`**: assigning them copies the value and the old variable stays valid. Numbers, `bool`, `char`, and tuples and arrays of `Copy` values are `Copy`. This is a property of the type, not of its size: `[i32; 1000]` is `Copy`, while a `String` is not, because it owns heap memory that a plain copy would share.

Usually a function only needs to look at a value. Then it **borrows** it through a **reference**, `&T`, and the caller keeps ownership:

```rust
fn count(s: &String) -> usize {
    s.len() // in bytes, not characters
}
let name = String::from("Ada");
let n = count(&name); // name is still usable
```

Take `&str` instead of `&String`: a `&str` parameter accepts a string literal and also a `&String`, because Rust turns `&String` into `&str` for you (**deref coercion**). It does not accept a `String` itself: pass `&name`, not `name`.

A **mutable reference**, `&mut T`, lets a function change what it borrows. `*` reaches the value behind a reference; method calls reach through by themselves:

```rust
fn add_one(n: &mut i32) {
    *n += 1;
}
fn exclaim(s: &mut String) {
    s.push_str("!"); // appends a &str
}
let mut x = 1;
add_one(&mut x); // x is 2
```

The rule: while a `&mut` to a value is in use, nothing else may use that value, neither another reference nor its owner, not even to read it. A borrow lasts until its last use, not to the end of the block:

```rust
let mut s = String::from("a");
let r = &mut s;
r.push_str("b");
println!("{s}"); // fine: r is not used after this
```

Swap the last two lines and it no longer compiles. This rule is what keeps Rust programs free of data races.

To build new text: `s.to_uppercase()` returns a new `String` and leaves `s` alone. `+` joins a `String` with a `&str`, and takes the `String` on its left by value: `let t = s + "!";` moves `s` into `t`. `s.len()` is the length in bytes, for a `String` and a `&str` alike.

## Assignment

In `src/lib.rs`:

- `add_suffix(word: &mut String, suffix: &str)` appends `suffix` to `word` in place.
- `swap_values(a: &mut i32, b: &mut i32)` swaps the two numbers: afterwards `a` holds what `b` held, and the other way round.
- `shout(s: &str) -> String` returns `s` in upper case followed by `!`: `shout("hi")` is `"HI!"`.
- `longer(a: &str, b: &str) -> String` returns an owned copy of the longer of the two, by length in bytes, and `a` when they are equally long.
