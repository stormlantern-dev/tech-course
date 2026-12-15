/// The sum of the words' lengths in bytes.
pub fn total_length(words: &[String]) -> usize {
    words.iter().map(|w| w.len()).sum()
}

/// The square of every even number, in order.
pub fn squares_of_evens(numbers: &[i32]) -> Vec<i32> {
    numbers
        .iter()
        .copied()
        .filter(|&n| n % 2 == 0)
        .map(|n| n * n)
        .collect()
}

/// How many words of `text` have at least `min` chars.
pub fn count_long_words(text: &str, min: usize) -> usize {
    text.split_whitespace()
        .filter(|w| w.chars().count() >= min)
        .count()
}

/// The mean of `values`, or None when there are none.
pub fn average(values: &[f64]) -> Option<f64> {
    if values.is_empty() {
        return None;
    }
    let total: f64 = values.iter().sum();
    Some(total / values.len() as f64)
}

/// Every index where `target` occurs, in order.
pub fn positions(values: &[i32], target: i32) -> Vec<usize> {
    values
        .iter()
        .copied()
        .enumerate()
        .filter(|&(_, v)| v == target)
        .map(|(i, _)| i)
        .collect()
}
