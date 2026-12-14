/// An age from text: "not a number: <s>" or "too old: <n>" when it is not one.
pub fn parse_age(s: &str) -> Result<u32, String> {
    let n: u32 = s.trim().parse().map_err(|_| format!("not a number: {s}"))?;
    if n > 150 {
        return Err(format!("too old: {n}"));
    }
    Ok(n)
}

/// The highest age, or None when there are none.
pub fn oldest(ages: &[u32]) -> Option<u32> {
    ages.iter().copied().max()
}

/// The sum of all ages, or the first error.
pub fn total_age(list: &[&str]) -> Result<u32, String> {
    let mut sum = 0;
    for s in list {
        sum += parse_age(s)?;
    }
    Ok(sum)
}
