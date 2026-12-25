"""Bounded scalar optimization, objective maps and least squares fitting."""

import ast
import operator
from io import BytesIO

import numpy as np
from scipy import optimize

# --- Restricted expression language ---------------------------------------
BINARY = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: np.power,
}
FUNCTIONS = {
    name: getattr(np, name)
    for name in ("sin", "cos", "tan", "sqrt", "log", "exp", "abs")
}
CONSTANTS = {"pi": np.pi, "e": np.e}


def expression(source, variables):
    """Translate only explicitly supported nodes to NumPy operations."""

    def build(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            number = float(node.value)
            return lambda env: number
        if isinstance(node, ast.Name):
            if node.id in variables:
                return lambda env: env[node.id]
            if node.id in CONSTANTS:
                return lambda env: CONSTANTS[node.id]
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            sign = -1 if isinstance(node.op, ast.USub) else 1
            arg = build(node.operand)
            return lambda env: sign * arg(env)
        if isinstance(node, ast.BinOp) and type(node.op) in BINARY:
            left, right = build(node.left), build(node.right)
            op = BINARY[type(node.op)]
            return lambda env: op(left(env), right(env))
        if (
            isinstance(node, ast.Call)
            and isinstance(node.func, ast.Name)
            and node.func.id in FUNCTIONS
            and len(node.args) == 1
            and not node.keywords
        ):
            func, arg = FUNCTIONS[node.func.id], build(node.args[0])
            return lambda env: func(arg(env))
        raise ValueError(
            f"Use {', '.join(variables)}, numbers, arithmetic and supported math functions only."
        )

    try:
        if len(source) > 240:
            raise ValueError("Limit the expression to 240 characters.")
        tree = ast.parse(source.strip().replace("^", "**"), mode="eval")
        if len(list(ast.walk(tree))) > 100:
            raise ValueError("Simplify the expression to fewer than 100 syntax nodes.")
        compute = build(tree.body)
    except (SyntaxError, OverflowError, RecursionError):
        raise ValueError(
            "Check your mathematical syntax and numeric constants."
        ) from None

    def calculate(**env):
        try:
            with np.errstate(all="ignore"):
                value = np.asarray(compute(env), dtype=float)
                if np.all(np.isfinite(value)) and np.all(np.abs(value) < 1e100):
                    return value
        except ArithmeticError:
            pass
        raise ValueError(
            "Function undefined or too large. Check the expression and bounds."
        )

    return calculate


# --- Regression data -------------------------------------------------------
def fit_data(data, degree):
    """Least squares in a scaled domain, converted back to ordinary powers of x."""
    if not data or degree not in range(1, 6):
        raise ValueError("Choose a two-column CSV and a polynomial degree from 1 to 5.")
    try:
        points = np.loadtxt(BytesIO(data), delimiter=",", ndmin=2, max_rows=10001)
    except ValueError:
        raise ValueError("Expected numeric x,y rows without a header.") from None
    if (
        points.shape[1] != 2
        or len(points) > 10000
        or not np.isfinite(points).all()
        or np.max(np.abs(points)) > 1e12
    ):
        raise ValueError("Provide up to 10000 finite x,y pairs within ±1e12.")
    x, y = points.T
    if len(np.unique(x)) <= degree or np.ptp(x) < 1e-10:
        raise ValueError(
            "Provide more distinct x values than the degree, with sufficient spread."
        )
    try:
        with np.errstate(over="raise", invalid="raise", divide="raise"):
            model, stats = np.polynomial.Polynomial.fit(x, y, degree, full=True)
            if stats[1] < degree + 1:
                raise ValueError("Ill-conditioned data. Lower the degree.")
            grid = np.linspace(x.min(), x.max(), 401)
            return {
                "points": points.tolist(),
                "curve": np.column_stack([grid, model(grid)]).tolist(),
                "coefficients": model.convert().coef.tolist(),
                "rmse": float(np.sqrt(np.mean((model(x) - y) ** 2))),
            }
    except (ArithmeticError, np.linalg.LinAlgError):
        raise ValueError("Rescale the input data before fitting.") from None


# --- Search and visualization ---------------------------------------------
def solve(
    formula="(x-2)^2 + (y+1)^2",
    dimensions=2,
    lower=-5.0,
    upper=5.0,
    x0=-3.0,
    y0=3.0,
    method="L-BFGS-B",
    goal="min",
):
    """Return the true objective and iteration path even when maximizing."""
    if dimensions not in (1, 2) or goal not in ("min", "max"):
        raise ValueError("Choose one or two variables and a minimum or maximum.")
    if not -1e6 <= lower < upper <= 1e6 or upper - lower < 1e-7:
        raise ValueError(
            "Bounds must increase, lie within ±1e6 and span at least 1e-7."
        )
    start = [x0, y0][:dimensions]
    if not all(lower <= v <= upper for v in start):
        raise ValueError("Starting coordinates must be inside the bounds.")
    variables = ("x", "y")[:dimensions]
    compute = expression(formula, variables)
    axis = np.linspace(lower, upper, 501 if dimensions == 1 else 121)
    grid = [axis] if dimensions == 1 else np.meshgrid(axis, axis)
    values = np.broadcast_to(compute(**dict(zip(variables, grid))), grid[0].shape)

    def objective(p):
        return float(compute(**dict(zip(variables, p)))) * (1 if goal == "min" else -1)

    path = [start]

    def record(p, convergence=None):
        path.append(p.tolist())

    bounds = [(lower, upper)] * dimensions
    if method == "evolution":
        result = optimize.differential_evolution(
            objective, bounds, x0=start, seed=42, maxiter=100, callback=record
        )
    elif method in ("L-BFGS-B", "Powell"):
        result = optimize.minimize(
            objective,
            start,
            method=method,
            bounds=bounds,
            callback=record,
            options={"maxiter": 300},
        )
    else:
        raise ValueError("Unknown optimization method.")
    # Some methods already report the final point in the last callback.
    if len(path) == 1 or path[-1] != result.x.tolist():
        record(result.x)
    return {
        "axis": axis.tolist(),
        "values": values.tolist(),
        "path": path,
        "history": [objective(p) * (1 if goal == "min" else -1) for p in path],
        "solution": result.x.tolist(),
        "value": float(result.fun) * (1 if goal == "min" else -1),
        "evaluations": int(result.nfev),
        "success": bool(result.success),
        "message": str(result.message),
    }
