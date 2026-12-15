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
        match self {
            ParseError::FieldCount(n) => write!(f, "expected 5 fields, got {n}"),
            ParseError::BadStatus(s) => write!(f, "bad status: {s}"),
            ParseError::BadDuration(s) => write!(f, "bad duration: {s}"),
        }
    }
}

impl std::error::Error for ParseError {}

/// A line "<time> <method> <path> <status> <n>ms" as an Entry.
pub fn parse_line(line: &str) -> Result<Entry, ParseError> {
    let fields: Vec<&str> = line.split_whitespace().collect();
    if fields.len() != 5 {
        return Err(ParseError::FieldCount(fields.len()));
    }
    let status = fields[3]
        .parse()
        .map_err(|_| ParseError::BadStatus(fields[3].to_string()))?;
    let bad_duration = || ParseError::BadDuration(fields[4].to_string());
    let number = fields[4].strip_suffix("ms").ok_or_else(bad_duration)?;
    let millis = number.parse().map_err(|_| bad_duration())?;
    Ok(Entry {
        method: fields[1].to_string(),
        path: fields[2].to_string(),
        status,
        millis,
    })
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
    let mut requests = 0;
    let mut malformed = 0;
    let mut by_status = HashMap::new();
    let mut by_path: HashMap<String, usize> = HashMap::new();
    let mut slowest: Option<(String, u32)> = None;
    let mut total_millis: u64 = 0;
    for line in text.lines() {
        if line.trim().is_empty() {
            continue;
        }
        let Ok(entry) = parse_line(line) else {
            malformed += 1;
            continue;
        };
        requests += 1;
        total_millis += u64::from(entry.millis);
        *by_status.entry(entry.status).or_insert(0) += 1;
        let slower = match &slowest {
            Some((_, ms)) => entry.millis > *ms,
            None => true,
        };
        if slower {
            slowest = Some((entry.path.clone(), entry.millis));
        }
        *by_path.entry(entry.path).or_insert(0) += 1;
    }
    let mut top_paths: Vec<(String, usize)> = by_path.into_iter().collect();
    top_paths.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    top_paths.truncate(top);
    let average_millis = if requests == 0 {
        None
    } else {
        Some(total_millis as f64 / requests as f64)
    };
    Report {
        requests,
        malformed,
        by_status,
        top_paths,
        slowest,
        average_millis,
    }
}

impl fmt::Display for Report {
    /// The report as text: see the lesson.
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        writeln!(f, "requests: {}", self.requests)?;
        writeln!(f, "malformed: {}", self.malformed)?;
        match self.average_millis {
            Some(ms) => writeln!(f, "average: {ms:.1} ms")?,
            None => writeln!(f, "average: -")?,
        }
        match &self.slowest {
            Some((path, ms)) => writeln!(f, "slowest: {path} ({ms} ms)")?,
            None => writeln!(f, "slowest: -")?,
        }
        let mut statuses: Vec<_> = self.by_status.iter().collect();
        statuses.sort();
        for (status, count) in statuses {
            writeln!(f, "status {status}: {count}")?;
        }
        write!(f, "top paths:")?;
        for (path, count) in &self.top_paths {
            write!(f, "\n  {path} {count}")?;
        }
        Ok(())
    }
}
