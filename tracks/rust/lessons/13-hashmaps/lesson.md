A `HashMap<K, V>` maps keys to values, like Java's `HashMap` or a Python `dict`. It is not in the prelude (the names every file sees), so bring it in with `use`:

```rust
use std::collections::HashMap;

let mut ages: HashMap<String, u32> = HashMap::new();
ages.insert("ada".to_string(), 36);   // a second insert with the same key replaces the value
ages.insert("alan".to_string(), 41);
println!("{:?}", ages.get("ada"));     // Some(36): an Option<&u32>
println!("{}", ages.contains_key("grace")); // false
ages.remove("alan");                   // returns Some(41)
println!("{}", ages.len());            // 1
```

`get` returns an `Option<&V>`, a reference into the map, because a key may be missing. A map with `String` keys can be searched with a `&str`, as above. The map owns its keys and values: `insert` moves them in.

## entry

Counting is the classic job, and the naive version (`get`, then `insert`) looks the key up twice. `entry(key)` finds the key's slot once; `or_insert(v)` puts `v` there if the key is missing, and in either case returns a `&mut V` to the value in the map:

```rust
let mut counts: HashMap<char, usize> = HashMap::new();
for c in "hello".chars() {
    *counts.entry(c).or_insert(0) += 1; // `*` to change the value behind the &mut
}
// {'h': 1, 'e': 1, 'l': 2, 'o': 1}
```

With a `Vec` as value, `or_insert(Vec::new())` gives a `&mut Vec`, and you can call `.push(x)` on it directly: a method call follows the reference by itself. `or_default()` is a shorter form that inserts the type's default value (0, an empty `Vec`, an empty `String`; `Default` is in lesson 16).

## Iterating

The order of a `HashMap` is **not defined**: it can differ between runs, so never rely on it (sort the keys first when order matters; lesson 14). `for (k, v) in &map` gives `(&K, &V)` pairs, and so does the iterator `map.iter()`; `map.into_iter()` (or `for (k, v) in map`) moves the pairs out as `(K, V)`; `map.keys()` and `map.values()` iterate over one side. Pairs can be collected into a map:

```rust
let m: HashMap<&str, i32> = vec![("a", 1), ("b", 2)].into_iter().collect();
```

## HashSet

A `HashSet<T>` holds each value at most once (`use std::collections::{HashMap, HashSet};` imports both). `insert` returns `true` if the value was new and `false` if it was already there, which makes "have I seen this?" a single call. `contains(&x)` asks without inserting.

```rust
let mut seen = HashSet::new();
println!("{}", seen.insert(3)); // true
println!("{}", seen.insert(3)); // false: already there
```

Keys of a map and values of a set must implement `Eq` and `Hash`: integers, `char`, `bool`, `String`, `&str`, and tuples of these do. `f64` does not (`NaN` is not equal to itself). For your own structs you derive them (lesson 16).

## Assignment

In `src/lib.rs`:

- `word_count(text: &str) -> HashMap<String, usize>` counts the words of `text`, split on whitespace and lowercased: `"The cat the"` gives `{"the": 2, "cat": 1}`.
- `has_duplicates(values: &[i32]) -> bool` is `true` when some value occurs more than once. Use a `HashSet`.
- `first_repeated(s: &str) -> Option<char>` scans `s` from left to right and returns the first `char` that has been seen before: in `"abcbad"` that is `'b'`. `None` if no char repeats.
- `index_by_length(words: &[&str]) -> HashMap<usize, Vec<String>>` groups the words by their length in `char`s; each list keeps the words in input order. Use `entry`.
