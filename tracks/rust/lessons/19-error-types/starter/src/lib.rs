use std::error::Error;
use std::fmt;
use std::num::ParseIntError;

/// What can be wrong with a `key = value` line.
#[derive(Debug, PartialEq)]
pub enum ConfigError {
    MissingEquals(String),
    EmptyKey,
    BadNumber(ParseIntError),
}

impl fmt::Display for ConfigError {
    /// "missing '=' in: <line>", "empty key" or "not a number: <error>".
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        todo!()
    }
}

// Implement std::error::Error for ConfigError here.

impl From<ParseIntError> for ConfigError {
    /// Wraps the error in `ConfigError::BadNumber`.
    fn from(e: ParseIntError) -> Self {
        todo!()
    }
}

/// A setting from a line like "port = 8080": the key and the number, both
/// without spaces around them.
pub fn parse_setting(line: &str) -> Result<(String, u32), ConfigError> {
    todo!()
}

/// The sum of the values of all non-empty lines, or the first error.
pub fn sum_settings(text: &str) -> Result<u32, Box<dyn Error>> {
    todo!()
}
