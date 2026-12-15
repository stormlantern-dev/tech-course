/// An age from text: "not a number: <s>" or "too old: <n>" when it is not one.
pub fn parse_age(s: &str) -> Result<u32, String> {
    let n: u32 = s.trim().parse().map_err(|_| format!("not a number: {s}"))?;
    if n > 150 {
        return Err(format!("too old: {n}"));
    }
    Ok(n)
}

/// The sum of all ages, or the first error.
pub fn total_age(list: &[&str]) -> Result<u32, String> {
    let mut sum = 0;
    for s in list {
        sum += parse_age(s)?;
    }
    Ok(sum)
}

/// A point "x,y" such as "3,4": "missing comma: <s>" or "not a number: <part>" when it is not one.
pub fn parse_point(s: &str) -> Result<(i32, i32), String> {
    let (x, y) = s.split_once(',').ok_or(format!("missing comma: {s}"))?;
    let (x, y) = (x.trim(), y.trim());
    let x: i32 = x.parse().map_err(|_| format!("not a number: {x}"))?;
    let y: i32 = y.parse().map_err(|_| format!("not a number: {y}"))?;
    Ok((x, y))
}
