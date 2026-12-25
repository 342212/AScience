"""Known extrema, regression and expression restrictions."""

import pytest

from ascience.optimization import fit_data, solve


@pytest.mark.parametrize("method", ["L-BFGS-B", "Powell", "evolution"])
def test_minimum(method):
    result = solve(method=method)
    assert result["solution"] == pytest.approx([2, -1], abs=1e-4)
    assert result["path"][-1] == result["solution"]
    assert result["history"][-1] == pytest.approx(0, abs=1e-7)


def test_maximum():
    r = solve("cos(x)+3", dimensions=1, lower=-2, upper=2, x0=1, goal="max")
    assert r["value"] == pytest.approx(4)
    assert r["success"]


@pytest.mark.parametrize(
    "formula",
    [
        "x.real",
        "open('file')",
        "__import__('os')",
        "x[0]",
        "lambda: 1",
        "log(x)",
        "1/0",
        "x+",
        "2**99999",
    ],
)
def test_reject(formula):
    with pytest.raises(ValueError):
        solve(formula)


def test_fit():
    r = fit_data(b"0,1\n1,4\n2,9\n3,16", 2)
    assert r["coefficients"] == pytest.approx([1, 2, 1])
    assert r["rmse"] < 1e-10


@pytest.mark.parametrize("data", [b"x,y", b"0,1\n0,2", b"1,2,3", b"1,nan\n2,3"])
def test_invalid_data(data):
    with pytest.raises(ValueError):
        fit_data(data, 1)
