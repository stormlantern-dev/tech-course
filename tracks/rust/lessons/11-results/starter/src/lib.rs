/// An age from text: "not a number: <s>" or "too old: <n>" when it is not one.
pub fn parse_age(s: &str) -> Result<u32, String> {
    todo!()
}

/// The sum of all ages, or the first error.
pub fn total_age(list: &[&str]) -> Result<u32, String> {
    todo!()
}

/// A point "x,y" such as "3,4": "missing comma: <s>" or "not a number: <part>" when it is not one.
pub fn parse_point(s: &str) -> Result<(i32, i32), String> {
    todo!()
}
