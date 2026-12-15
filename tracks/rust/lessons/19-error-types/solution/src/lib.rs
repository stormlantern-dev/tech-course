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
        match self {
            ConfigError::MissingEquals(line) => write!(f, "missing '=' in: {line}"),
            ConfigError::EmptyKey => write!(f, "empty key"),
            ConfigError::BadNumber(e) => write!(f, "not a number: {e}"),
        }
    }
}

impl Error for ConfigError {}

impl From<ParseIntError> for ConfigError {
    /// Wraps the error in `ConfigError::BadNumber`.
    fn from(e: ParseIntError) -> Self {
        ConfigError::BadNumber(e)
    }
}

/// A setting from a line like "port = 8080": the key and the number, both
/// without spaces around them.
pub fn parse_setting(line: &str) -> Result<(String, u32), ConfigError> {
    let (key, value) = line
        .split_once('=')
        .ok_or_else(|| ConfigError::MissingEquals(line.to_string()))?;
    let key = key.trim();
    if key.is_empty() {
        return Err(ConfigError::EmptyKey);
    }
    let value: u32 = value.trim().parse()?;
    Ok((key.to_string(), value))
}

/// The sum of the values of all non-empty lines, or the first error.
pub fn sum_settings(text: &str) -> Result<u32, Box<dyn Error>> {
    let mut total = 0;
    for line in text.lines() {
        if line.trim().is_empty() {
            continue;
        }
        let (_, value) = parse_setting(line)?;
        total += value;
    }
    Ok(total)
}
