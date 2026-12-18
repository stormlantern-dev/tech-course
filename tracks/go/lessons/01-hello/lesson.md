Welcome! This course runs the **real Go toolchain** inside a Linux that runs in your browser tab. The editor above the terminal holds your code; the terminal below it is a [Nushell](https://www.nushell.sh/) shell where you run `go`.

Every Go program starts in a **package**. A program you can run is in `package main`, and it starts in the function `main`:

```go
package main

import "fmt"

func main() {
	fmt.Println("Hello, world!")
}
```

- `import "fmt"` brings in the standard library's formatting package.
- `fmt.Println` prints its arguments, separated by spaces, and then ends the line (the "ln" is for *line*).
- Names that start with a capital letter (`Println`) are **exported**: other packages can use them.

Statements run from top to bottom, one per line, without semicolons. So each `Println` call prints one line, and two calls print two lines:

```go
fmt.Println("first line")
fmt.Println("second line")
```

(You can also put a line break inside a string with `\n`: `fmt.Println("first\nsecond")` prints the same two lines. Two calls read more clearly.)

Next to `main.go` is `go.mod`. It makes this directory a **module**: a unit of code with a name (`module hello`) and the Go version it was written for. Every command you run here (`go run .`, `go test`, `go build`) works on the module in the current directory.

Run the program with the **Run** button, or type it in the terminal:

```
go run .
```

`go run` compiles the program to a temporary binary and runs it. The first build of a lesson takes a few seconds: the compiler itself runs in your browser tab, compiled to WebAssembly.

## Assignment

Change `main` so that the program prints exactly these two lines, one `fmt.Println` call per line:

```
Hello, Go!
I am learning Go in my browser.
```

Save with Ctrl+S (the editor also saves by itself), run it, then press **Check** (or type `check`).
