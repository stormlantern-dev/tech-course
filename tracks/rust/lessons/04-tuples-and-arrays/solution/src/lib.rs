/// The smallest and the largest value, in that order.
pub fn min_max(values: [i32; 5]) -> (i32, i32) {
    let mut min = values[0];
    let mut max = values[0];
    for v in values {
        if v < min {
            min = v;
        }
        if v > max {
            max = v;
        }
    }
    (min, max)
}

/// The mean of the four values.
pub fn average(values: [f64; 4]) -> f64 {
    let mut sum = 0.0;
    for v in values {
        sum += v;
    }
    sum / values.len() as f64
}

/// How many values are strictly greater than `limit`.
pub fn count_above(values: [i32; 6], limit: i32) -> usize {
    let mut count = 0;
    for v in values {
        if v > limit {
            count += 1;
        }
    }
    count
}

/// The pair the other way round: (7, true) becomes (true, 7).
pub fn swap(pair: (i32, bool)) -> (bool, i32) {
    let (n, flag) = pair;
    (flag, n)
}
