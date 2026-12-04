import unittest
import sympy as sp
from backend.main import normalize_latex, parse_latex_function, analyze, AnalysisRequest, x


class ReadableMathTests(unittest.TestCase):
    def test_product_boundary(self):
        raw = r"\cos x+\sin x\cdot\sec^{2}x"
        expected = sp.cos(x) + sp.sin(x)*sp.sec(x)**2
        self.assertEqual(sp.simplify(parse_latex_function(raw)-expected), 0)

    def test_explicit_argument_boundary(self):
        raw = r"\sin(x\cdot\sec^{2}(x))"
        expected = sp.sin(x*sp.sec(x)**2)
        self.assertEqual(sp.simplify(parse_latex_function(raw)-expected), 0)

    def test_formatted_derivative(self):
        result = analyze(AnalysisRequest(expression="x^3+2*x", operation="differentiate"))
        self.assertEqual(result["answer_latex"], sp.latex(3*x**2+2))
        self.assertEqual(len(result["steps"]), len(result["step_latex"]))

    def test_formatted_integral(self):
        result = analyze(AnalysisRequest(expression="x", operation="integrate"))
        self.assertIn(r"\frac", result["answer_latex"])
        self.assertTrue(result["answer_latex"].endswith(" + C"))


if __name__ == "__main__":
    unittest.main()
