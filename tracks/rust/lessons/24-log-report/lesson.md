Time to put the pieces together: a library that reads a web server's access log and reports on it. Each line looks like this:

```
2026-12-14T10:00:00Z GET /api/users 200 12ms
```

time, method, path, status and duration, separated by spaces. Real logs are messy, so the report must survive lines that do not fit, count them, and carry on.

## How to structure it

Split parsing from adding up. `parse_line` turns one line into an `Entry` or a `ParseError` and knows nothing about the rest of the log. `analyze` goes through the lines, builds the `Report`, and never fails: a line that does not parse is counted, not fatal. `Display` for `Report` makes the text, and `src/main.rs` runs it on a small sample, so `cargo run` shows your report while you work.

What you need, and where it came from:

- `split_whitespace` (lesson 10) splits on runs of spaces, so double spaces are harmless. `.collect()` into a `Vec<&str>` (lesson 12) lets you check the count and index the fields.
- `parse` with `map_err` and `?` (lesson 11), and `ok_or_else` for an `Option` that should be an error. The error enum and its `Display` are lesson 19.
- `text.lines()` (lesson 19) iterates over the lines of a text. One method you have not used yet: `"12ms".strip_suffix("ms")` is `Some("12")`, or `None` when the text does not end in it.
- `let ... else` (lesson 9) works for `Result` too: `let Ok(entry) = parse_line(line) else { ... };`.
- Counting is a `HashMap` with `entry(key).or_insert(0)` (lesson 13). A status is a `u16`, so a number above 65535 is a bad status, which `parse` finds for you.
- A ranking needs a **tie-break**. Iteration order of a `HashMap` is not defined, so without one, equal counts come out in a different order from run to run. Collect the counts into a `Vec`, sort by count descending and then by path (`then_with`, lesson 14), and `truncate` to the first `top`.
- `writeln!` is `write!` (lesson 16) with a newline at the end. Each returns a `fmt::Result`: put `?` after every one, and end `fmt` with `Ok(())` (lesson 11). For "no newline after the last line", write the lines that are always there with `writeln!`, `write!` the `top paths:` header without one, and start each path line with its own `\n`.
- `max_by_key` gives the *last* of equal maxima (lesson 12), and the report wants the first slowest request: compare with `>` in your loop instead.

## The text

For the sample in the tests, with `top` 2:

```
requests: 7
malformed: 2
average: 85.0 ms
slowest: /api/orders (250 ms)
status 200: 4
status 201: 1
status 404: 1
status 500: 1
top paths:
  /api/users 3
  /api/orders 2
```

Statuses in ascending order, the average with one decimal, and `-` for the average and the slowest request when there are no requests. No newline after the last line.

## Assignment

In `src/lib.rs`:

- `Display` for `ParseError`: `expected 5 fields, got 3`, `bad status: abc`, `bad duration: fast`.
- `parse_line(line)`: exactly 5 fields; the status a `u16`; the duration a whole number followed by `ms`. The time is not checked.
- `analyze(text, top)`: empty lines (or lines of only spaces) are skipped and not counted; every other line is a request or a malformed line. `slowest` is the first request with the highest time; `average_millis` is `None` without requests.
- `Display` for `Report`, as shown above.
