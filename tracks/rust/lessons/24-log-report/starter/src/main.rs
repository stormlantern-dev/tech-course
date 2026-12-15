const SAMPLE: &str = "2026-12-14T10:00:00Z GET /api/users 200 12ms
2026-12-14T10:00:01Z GET /api/orders 200 250ms
2026-12-14T10:00:01Z POST /api/orders 201 40ms
this line is not a request
2026-12-14T10:00:02Z GET /api/users 200 9ms
2026-12-14T10:00:03Z GET /missing 404 3ms
2026-12-14T10:00:04Z GET /api/users 500 31ms
2026-12-14T10:00:05Z GET /api/orders 200 fast
";

fn main() {
    let report = logreport::analyze(SAMPLE, 2);
    println!("{report}");
}
