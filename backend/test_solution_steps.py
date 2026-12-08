import unittest
from unittest.mock import patch
import sympy as sp

from backend.main import AnalysisRequest, analyze


class WorkedSolutionsTests(unittest.TestCase):
    def solve(self, expression, operation):
        result = analyze(AnalysisRequest(expression=expression, operation=operation))
        self.assertEqual(len(result["steps"]), len(result["step_latex"]))
        self.assertGreater(len(result["steps"]), 3)
        return result

    def check_rule(self, result, name):
        self.assertIn(name.lower(), " ".join(result["steps"]).lower())

    def test_answer_only_skips_worked_steps(self):
        with patch("backend.main.detailed_solution") as detailed:
            r = analyze(AnalysisRequest(expression="x^3+2*x", operation="differentiate", include_steps=False))
            detailed.assert_not_called()
        self.assertEqual(r["answer"], "3*x**2 + 2")
        self.assertFalse(r["steps_included"])
        self.assertNotIn("steps", r)
        self.assertNotIn("step_latex", r)

    def test_polynomial_derivative(self):
        r = self.solve("x^3+2*x", "differentiate")
        self.assertEqual(sp.sympify(r["answer"]), 3*sp.Symbol("x")**2+2)
        self.check_rule(r,"power rule")
        self.check_rule(r,"sum rule")

    def test_chain_and_quotient(self):
        self.check_rule(self.solve("sin(x^2)", "differentiate"),"chain rule")
        self.check_rule(self.solve("sin(x)/x", "differentiate"),"quotient rule")

    def test_product(self):
        self.check_rule(self.solve("x*sin(x)", "differentiate"),"product rule")

    def test_integral_methods(self):
        self.check_rule(self.solve("x^3+2*x", "integrate"),"power rule")
        self.check_rule(self.solve("2*x*cos(x^2)", "integrate"),"substitution")
        self.check_rule(self.solve("x*exp(x)", "integrate"),"integration by parts")

    def test_stationary_points(self):
        r=self.solve("x^2-4*x+3","maxima_minima")
        self.assertEqual(r["answer"][0]["type"],"local minimum")
        self.check_rule(r,"second derivative")
        self.check_rule(r,"classification")

    def test_domain_and_discontinuity(self):
        self.check_rule(self.solve("sqrt(x-2)","domain"),"even root")
        self.check_rule(self.solve("1/(x-2)","discontinuity"),"denominator")

    def test_graph(self):
        r=self.solve("3","graph")
        self.assertEqual(len(r["graph"]["y"]),500)
        self.assertEqual(set(r["graph"]["y"]),{3.0})


if __name__ == "__main__":
    unittest.main()
