Sorting is a method on slices, so on a `Vec` too. It sorts **in place** and returns nothing:

```rust
let mut v = vec![3, 1, 2];
v.sort();      // [1, 2, 3]
v.reverse();   // [3, 2, 1]: reverses the order, whatever it is
```

`sort` is **stable**: equal elements keep their order. `sort_unstable` may swap equal elements, and is faster and needs no extra memory; for plain numbers you cannot see the difference. To sort a copy of a borrowed slice, make an owned one first: `values.to_vec()` copies a slice into a new `Vec`.

## Comparing

`sort` needs the element type to have a total order, the trait `Ord`. Comparing two values with `a.cmp(&b)` gives a `std::cmp::Ordering`, an enum with the variants `Less`, `Equal` and `Greater`. To sort any other way, pass a key or a comparison:

```rust
let mut words = vec!["pear", "fig", "apple"];
words.sort_by_key(|w| w.len());                 // ["fig", "pear", "apple"]
words.sort_by(|a, b| b.cmp(a));                 // ["pear", "fig", "apple"]: descending
```

`sort_by` wants a closure that returns an `Ordering`. `Ordering` has methods to combine comparisons:

- `o.reverse()` flips it: `Less` becomes `Greater`.
- `o.then(other)` is `o`, unless `o` is `Equal`; then it is `other`. That is a tie-break.
- `o.then_with(|| ...)` does the same, but only computes the tie-break when it is needed.

```rust
// Oldest first; people of the same age by name.
people.sort_by(|a, b| b.age.cmp(&a.age).then_with(|| a.name.cmp(&b.name)));
```

Swapping `a` and `b` is the usual way to sort descending. For a key, wrap it in `std::cmp::Reverse`, which compares backwards: `v.sort_by_key(|p| Reverse(p.age))`. Tuples compare element by element, so `(len, word)` as a key sorts by length, then by word; but a key is returned by value and cannot borrow from the element, so that needs a `clone()`. `sort_by` avoids the copy.

## Floats are not Ord

`vec_of_f64.sort()` does not compile. `f64` implements only `PartialOrd`, the "partial" order: `NaN` (not a number, e.g. `0.0 / 0.0`) is neither less than, equal to, nor greater than anything, itself included, so `a.partial_cmp(&b)` returns an `Option<Ordering>` that is `None` for it. A sort needs an answer for every pair. `a.total_cmp(&b)` gives one: it orders every `f64`, putting `-0.0` before `0.0` and `NaN` at the ends.

```rust
let mut xs = vec![2.5, -1.0, 0.5];
xs.sort_by(|a, b| a.total_cmp(b)); // [-1.0, 0.5, 2.5]
```

## Deriving an order

`#[derive(PartialEq, Eq, PartialOrd, Ord)]` on a struct compares the fields in the order they are declared, like a tuple: the first field decides, the next breaks ties. On an enum, earlier variants come first. Then `sort()` works on a `Vec` of them.

Two helpers that go with sorting: `v.dedup()` removes **consecutive** duplicates (sort first to remove them all), and `v.truncate(n)` keeps only the first `n` elements (it does nothing if there are fewer).

## Assignment

In `src/lib.rs`:

- `sorted_desc(values: &[i32]) -> Vec<i32>` returns the values sorted from largest to smallest.
- `by_length(words: &mut [String])` sorts the words in place: shortest first (by `len()`), and words of the same length alphabetically.
- `top_words(counts: &HashMap<String, usize>, n: usize) -> Vec<(String, usize)>` returns the `n` most frequent words with their counts: highest count first, equal counts alphabetically by word. If there are fewer than `n` words, it returns all of them.
- `sort_scores(scores: &mut [f64])` sorts the scores in place, smallest first, with `total_cmp`.
