A **closure** is a function you write in place. Unlike an `fn`, it can use the variables around it:

```rust
let add_one = |x: i32| x + 1;   // parameters go between bars
let min = 3;
let is_long = |w: &str| {        // a block, for more than one expression
    let n = w.chars().count();
    n >= min                     // uses `min` from the enclosing scope
};
println!("{} {}", add_one(1), is_long("rust")); // 2 true
```

Parameter and return types are usually inferred. A closure **captures** each outside variable in the least demanding way its body allows: by `&` reference to read it, by `&mut` to change it, by value only when it must own it. Write `move` before the bars (`move |x| x + min`) to make it take every captured variable by value. You need that when the closure outlives the scope it was made in, for example when it runs on another thread (lesson 21).

## Iterators

An **iterator** hands out values one at a time. `Iterator` is a trait (a set of methods a type provides; more in lesson 16) built on one method, `next`, which returns `Some(item)` until it returns `None`:

```rust
let v = vec![10, 20];
let mut it = v.iter();        // `mut`: next() advances it
println!("{:?}", it.next());  // Some(10)
println!("{:?}", it.next());  // Some(20)
println!("{:?}", it.next());  // None
```

A `Vec` (or slice) gives three kinds:

- `v.iter()` borrows: the items are `&T`.
- `v.iter_mut()` borrows mutably: the items are `&mut T`.
- `v.into_iter()` consumes `v`: the items are `T`, and `v` is gone.

A `for` loop calls `into_iter()` on what you give it. On `&v` that is `v.iter()`, on `&mut v` it is `v.iter_mut()`, and on `v` it moves `v`: exactly the three loops of lesson 6.

## Adapters and consumers

**Adapters** turn an iterator into another one: `map(f)`, `filter(f)`, `enumerate()` (pairs `(index, item)`), `zip(other)` (pairs from two iterators), `rev()`, `take(n)`, `skip(n)`. **Consumers** pull every item through and produce a result: `sum()`, `count()`, `max()` and `min()` (an `Option`), `any(f)`, `all(f)`, `find(f)` (the first match, as an `Option`), `position(f)` (its index, `Option<usize>`), `max_by_key(f)` and `min_by_key(f)` (the item with the largest or smallest key; on a tie `max_by_key` gives the **last** such item and `min_by_key` the first), and `collect()`.

Adapters are **lazy**: `v.iter().map(|x| x * 2);` on its own computes nothing, and the compiler warns about it. Work happens only when a consumer asks for items, one at a time, without building lists in between.

```rust
let v = vec![3, 8, 5, 12];
let big: Vec<i32> = v.iter().copied().filter(|&x| x > 4).map(|x| x * 10).collect(); // [80, 50, 120]
let total: i32 = v.iter().sum();                          // 28
let first_big = v.iter().position(|x| *x > 4);            // Some(1)
let backwards: String = "abc".chars().rev().collect();    // "cba"
let longest = ["a", "abc", "ab"].iter().max_by_key(|w| w.len()); // Some("abc")
```

Three things trip people up:

- `v.iter()` gives `&i32`, not `i32`. `copied()` turns the items into values (for `Copy` types such as numbers); `cloned()` clones each one (for a `String`, say).
- `filter` hands its closure a **reference** to each item, so it cannot take the item away. After `copied()` that is a `&i32`. The pattern `|&x|` takes the reference apart and binds `x` to the number; `|x| *x > 4` does the same. A pair from `enumerate` comes apart the same way: `|&(i, x)|`.
- A range is an iterator too: `(1..=3).map(|x| x * x)` gives 1, 4, 9. The parentheses are needed: in `1..=3.map(...)` the method call binds to the `3`.
- `collect` and `sum` can produce several types, so tell them which: annotate the variable (`let v: Vec<i32> = ...`) or use the "turbofish", `collect::<Vec<_>>()`, where `_` lets the compiler fill in the item type. `char`s collect into a `String`.

## Assignment

In `src/lib.rs`, using iterators rather than `for` loops:

- `total_length(words: &[String]) -> usize` returns the sum of the words' lengths in bytes (`len()`), with `map` and `sum`.
- `squares_of_evens(numbers: &[i32]) -> Vec<i32>` returns the square of every even number, in order: `[1, 2, 3, 4]` gives `[4, 16]`. Negative even numbers count too.
- `count_long_words(text: &str, min: usize) -> usize` counts the words (split on whitespace) that have at least `min` characters, counted in `char`s, not bytes.
- `average(values: &[f64]) -> Option<f64>` returns the mean, or `None` for an empty slice.
- `positions(values: &[i32], target: i32) -> Vec<usize>` returns every index where `target` occurs, in order, with `enumerate`, `filter` and `map`.
