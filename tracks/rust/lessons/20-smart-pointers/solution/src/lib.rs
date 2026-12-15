use std::cell::RefCell;
use std::rc::Rc;

/// An arithmetic expression: a tree of numbers and operations.
#[derive(Debug)]
pub enum Expr {
    Num(f64),
    Add(Box<Expr>, Box<Expr>),
    Mul(Box<Expr>, Box<Expr>),
    Neg(Box<Expr>),
}

impl Expr {
    /// The value of the expression.
    pub fn eval(&self) -> f64 {
        match self {
            Expr::Num(n) => *n,
            Expr::Add(a, b) => a.eval() + b.eval(),
            Expr::Mul(a, b) => a.eval() * b.eval(),
            Expr::Neg(e) => -e.eval(),
        }
    }

    /// How many numbers the expression contains.
    pub fn count_nums(&self) -> usize {
        match self {
            Expr::Num(_) => 1,
            Expr::Add(a, b) | Expr::Mul(a, b) => a.count_nums() + b.count_nums(),
            Expr::Neg(e) => e.count_nums(),
        }
    }
}

/// A list of strings with any number of owners, each of which can change it.
pub type Shared = Rc<RefCell<Vec<String>>>;

/// A new, empty shared list.
pub fn new_shared() -> Shared {
    Rc::new(RefCell::new(Vec::new()))
}

/// Adds `item` to the end of the list.
pub fn add(list: &Shared, item: &str) {
    list.borrow_mut().push(item.to_string());
}

/// Another owner of the same list.
pub fn share(list: &Shared) -> Shared {
    Rc::clone(list)
}
