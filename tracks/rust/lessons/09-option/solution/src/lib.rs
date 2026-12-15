/// The highest age, or None when there are none. Use a loop.
pub fn oldest(ages: &[u32]) -> Option<u32> {
    let mut best: Option<u32> = None;
    for age in ages {
        match best {
            Some(b) if b >= *age => {}
            _ => best = Some(*age),
        }
    }
    best
}

/// a / b (integer division), or None when b is 0.
pub fn divide(a: i32, b: i32) -> Option<i32> {
    if b == 0 { None } else { Some(a / b) }
}

/// The second value, or None when there are fewer than two.
pub fn second(values: &[i32]) -> Option<i32> {
    values.get(1).copied()
}

/// The first value plus the last one, or None for an empty slice. Use `?`.
pub fn first_plus_last(values: &[i32]) -> Option<i32> {
    let first = values.first()?;
    let last = values.last()?;
    Some(*first + *last)
}
