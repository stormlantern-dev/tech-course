/// The boiling point of water at sea level, in Celsius.
pub const BOILING_POINT_C: i32 = 100;

/// Converts a temperature: F = C × 9/5 + 32.
pub fn celsius_to_fahrenheit(c: i32) -> f64 {
    c as f64 * 9.0 / 5.0 + 32.0
}

/// A sentence like "Ada is 36 years old".
pub fn describe(name: &str, age: u32) -> String {
    format!("{name} is {age} years old")
}
