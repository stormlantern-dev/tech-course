Rust has two main string types. A `String` owns its text, on the heap, and can grow (`let mut s = String::new(); s.push('a'); s.push_str("bc");`). A `&str` borrows text that lives somewhere else: in a `String`, or in the program itself for a literal. Take `&str` parameters (a `&String` coerces to one) and return a `String` when you build new text.

Both hold **UTF-8**: a character takes one to four bytes. That has consequences:

```rust
let s = "héllo";
s.len()            // 6: bytes, because é takes two
s.chars().count()  // 5: characters
```

- `s[0]` does not compile: a byte index could land in the middle of a character, so Rust offers no indexing.
- `&s[a..b]` slices by **byte offsets**: `&s[0..1]` is `"h"`, `&s[..3]` is `"hé"`, `&s[3..]` is `"llo"`. An offset inside a character, like `&s[0..2]`, **panics**.
- `for c in s.chars()` walks the characters. A `char` is one Unicode scalar value, written in single quotes: `'é'`.

`char` methods: `c.is_alphabetic()`, `c.is_ascii_digit()`, `c.is_whitespace()`, and `c.to_ascii_uppercase()` / `c.to_ascii_lowercase()`, which change ASCII letters and leave every other character as it is.

`&str` methods (a `String` has them too):

- `trim()`: a `&str` without whitespace at both ends. `is_empty()`: no bytes at all, `""`.
- `contains`, `starts_with`, `ends_with`: `bool`.
- `find(pat)`: the byte offset where `pat` first occurs, as an `Option<usize>`. That offset is always on a character boundary, so it is safe to slice with.
- `split_once(',')`: `Some(("a", "b"))` for `"a,b"`, split at the first match, or `None`.
- `replace("a", "b")` and `to_lowercase()` / `to_uppercase()`: a new `String`.
- `split_whitespace()` and `split(',')` give the pieces one by one, for a `for` loop: `for word in s.split_whitespace() { ... }`. `split_whitespace` skips empty pieces; `split` does not (`"a,,b"` has three).

A pattern (`pat`) can be a `&str`, a `char`, or a function that takes a `char` and returns `bool`, such as `char::is_whitespace`:

```rust
"to be".find(' ')                    // Some(2)
"to\tbe".find(char::is_whitespace)   // Some(2)
"tobe".find(char::is_whitespace)     // None
```

**Formatting.** After the `:` inside `{}` you can say how to print a value:

```rust
format!("{:?}", "hi")      // "\"hi\"": Debug, with quotes and escapes
format!("[{:>6}]", "ab")   // "[    ab]": width 6, right-aligned
format!("[{:<6}]", "ab")   // "[ab    ]": left-aligned
format!("[{:^6}]", "ab")   // "[  ab  ]": centred
format!("{:03}", 7)        // "007": zero-padded to width 3
format!("{:.2}", 3.14159)  // "3.14": two digits after the point
format!("{x:>5}")          // a named variable works the same way
```

## Assignment

In `src/lib.rs`:

- `first_word(s: &str) -> &str` returns the first word of `s`, where words are separated by whitespace (spaces, tabs, newlines), or `""` when there is none. `first_word("  hi there")` is `"hi"`. Return a slice of `s`, not a new `String`.
- `initials(name: &str) -> String` returns the first character of every word, uppercased (ASCII letters): `"Grace Brewster Hopper"` gives `"GBH"`, and `"ada lovelace"` gives `"AL"`.
- `count_vowels(s: &str) -> usize` counts the ASCII vowels a, e, i, o and u, in either case: `"AEIOU aeiou"` has 10. Other characters, such as `é`, do not count.
- `price(cents: u32) -> String` returns the amount with two digits for the cents: `1205` gives `"12.05"` and `7` gives `"0.07"`. Use integer arithmetic, not `f64`.
