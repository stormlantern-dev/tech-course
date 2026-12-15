use std::collections::HashMap;
use std::fmt;

/// One request from the log.
#[derive(Debug, PartialEq)]
pub struct Entry {
    pub method: String,
    pub path: String,
    pub status: u16,
    pub millis: u32,
}

/// Why a line is not a request.
#[derive(Debug, PartialEq)]
pub enum ParseError {
    /// The line does not have 5 fields; how many it has.
    FieldCount(usize),
    /// The status is not a number; the field as it was.
    BadStatus(String),
    /// The duration is not a whole number of milliseconds ("12ms"); the field.
    BadDuration(String),
}

impl fmt::Display for ParseError {
    /// "expected 5 fields, got 3", "bad status: abc", "bad duration: fast".
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        todo!()
    }
}

impl std::error::Error for ParseError {}

/// A line "<time> <method> <path> <status> <n>ms" as an Entry.
pub fn parse_line(line: &str) -> Result<Entry, ParseError> {
    todo!()
}

/// What `analyze` finds in a log.
#[derive(Debug, PartialEq)]
pub struct Report {
    /// Lines that are requests.
    pub requests: usize,
    /// Lines that are not (empty lines are neither).
    pub malformed: usize,
    /// How many requests had each status.
    pub by_status: HashMap<u16, usize>,
    /// The `top` most requested paths, most first, then by path.
    pub top_paths: Vec<(String, usize)>,
    /// The slowest request's path and time (the first one on a tie).
    pub slowest: Option<(String, u32)>,
    /// The average time in milliseconds.
    pub average_millis: Option<f64>,
}

/// The report on a whole log, one request per line.
pub fn analyze(text: &str, top: usize) -> Report {
    todo!()
}

impl fmt::Display for Report {
    /// The report as text: see the lesson.
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        todo!()
    }
}
