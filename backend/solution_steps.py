"""Deterministic worked mathematics for the existing numbered results UI.

Each explanatory row is followed by an optional typeset calculation. The
answer itself remains the responsibility of the original symbolic solver.
"""
import sympy as sp
from sympy.integrals.manualintegrate import integral_steps


class Steps:
    def __init__(self):
        self.text = []
        self.latex = []

    def add(self, text, formula=None):
        if len(self.text) >= 70:
            return
        self.text.append(text)
        self.latex.append(None)
        if formula is not None:
            self.text.append(formula[1])
            self.latex.append(formula[0])

    def equation(self, text, lhs, rhs):
        self.add(text, (lhs + "=" + sp.latex(rhs), lhs + " = " + str(rhs)))

    def apply(self, result):
        result["steps"] = self.text
        result["step_latex"] = self.latex


def dtex(e, x):
    return r"\frac{d}{d" + sp.latex(x) + r"}\left(" + sp.latex(e) + r"\right)"


def itex(e, x):
    return r"\int " + sp.latex(e) + r"\,d" + sp.latex(x)


def derivative_steps(s, e, x, depth=0):
    if depth >= 5 or len(s.text) >= 48:
        return
    derivative = sp.diff(e, x)
    if not e.has(x):
        s.equation("Constant rule: a constant has derivative zero.", dtex(e, x), derivative)
    elif e == x:
        s.equation("Identity rule: the derivative of the variable is 1.", dtex(e, x), derivative)
    elif e.is_Add:
        s.add("Sum rule: differentiate every term separately.", (dtex(e, x) + "=" + "+".join(dtex(t, x) for t in e.as_ordered_terms()), "Differentiate each term and add the results."))
        for t in e.as_ordered_terms():
            derivative_steps(s, t, x, depth + 1)
        s.equation("Combine the derivatives and simplify.", dtex(e, x), derivative)
    else:
        c, rest = e.as_independent(x, as_Add=False)
        if c != 1:
            s.add("Constant multiple rule: take the constant factor outside the derivative.", (dtex(e, x) + "=" + sp.latex(c) + r"\," + dtex(rest, x), str(c) + " times the derivative of " + str(rest)))
            derivative_steps(s, rest, x, depth + 1)
            s.equation("Multiply the derivative by the constant.", dtex(e, x), derivative)
            return
        num, den = sp.fraction(e)
        if den != 1 and den.has(x) and num.has(x):
            s.add("Quotient rule: differentiate the numerator and denominator separately.", (r"\left(\frac{u}{v}\right)'=\frac{u'v-uv'}{v^2}", "(u/v)' = (u'v - uv')/v^2"))
            s.add("Identify numerator u and denominator v.", ("u=" + sp.latex(num) + r",\quad v=" + sp.latex(den), "u = " + str(num) + ", v = " + str(den)))
            derivative_steps(s, num, x, depth + 1)
            derivative_steps(s, den, x, depth + 1)
            s.add("Substitute the two derivatives into the quotient rule.", (r"\frac{\left(" + sp.latex(sp.diff(num,x)) + r"\right)\left(" + sp.latex(den) + r"\right)-\left(" + sp.latex(num) + r"\right)\left(" + sp.latex(sp.diff(den,x)) + r"\right)}{\left(" + sp.latex(den) + r"\right)^2}", "Substitute u, v, u' and v'."))
        elif e.is_Mul:
            factors = list(e.args)
            s.add("Product rule: differentiate one factor at a time, leaving the others unchanged.", (r"(uv)'=u'v+uv'", "(uv)' = u'v + uv'"))
            for f in factors:
                derivative_steps(s, f, x, depth + 1)
            terms = [sp.latex(sp.Mul(*[g for j,g in enumerate(factors) if j != i])) + r"\left(" + sp.latex(sp.diff(f,x)) + r"\right)" for i,f in enumerate(factors)]
            s.add("Add the products obtained by differentiating each factor.", ("+".join(terms), "Sum the product-rule terms."))
        elif e.is_Pow and not e.exp.has(x):
            base, n = e.as_base_exp()
            s.add("Power rule (with the chain rule for an inner function).", (r"\frac{d}{dx}u^n=nu^{n-1}u'", "d(u^n)/dx = n*u^(n-1)*u'"))
            if base != x:
                derivative_steps(s, base, x, depth + 1)
            s.add("Substitute the exponent, base and derivative of the base.", (sp.latex(n) + r"\left(" + sp.latex(base) + r"\right)^{" + sp.latex(n-1) + r"}\left(" + sp.latex(sp.diff(base,x)) + r"\right)", str(n) + "*(" + str(base) + ")^(" + str(n-1) + ")*(" + str(sp.diff(base,x)) + ")"))
        elif e.is_Pow and not e.base.has(x) and e.base.is_positive:
            s.add("Exponential rule: differentiate the exponent and multiply by the original exponential and the logarithm of the base.", (r"(a^u)'=a^u\ln(a)u'", "(a^u)' = a^u ln(a) u'"))
            derivative_steps(s, e.exp, x, depth + 1)
        elif e.func in (sp.sin,sp.cos,sp.tan,sp.sec,sp.csc,sp.cot,sp.exp,sp.log) and len(e.args) == 1:
            u = e.args[0]
            t = sp.Symbol("u", real=True)
            outer = sp.diff(e.func(t),t)
            s.add("Standard derivative of the outer function.", (dtex(e.func(t),t) + "=" + sp.latex(outer), str(sp.diff(e.func(t),t))))
            if u != x:
                s.add("Chain rule: multiply the outer derivative by the derivative of the inner function.", (r"u=" + sp.latex(u), "u = " + str(u)))
                derivative_steps(s,u,x,depth+1)
                s.add("Substitute the inner function and its derivative.", (r"\left(" + sp.latex(outer.subs(t,u)) + r"\right)\left(" + sp.latex(sp.diff(u,x)) + r"\right)", str(outer.subs(t,u)) + " * " + str(sp.diff(u,x))))
        else:
            s.equation("Apply symbolic differentiation. A more detailed rule breakdown is not available for this form.", dtex(e,x), derivative)
            return
        s.equation("Simplify the derivative.", dtex(e,x), derivative)


def integral_rule(s, rule, depth=0):
    """Explain supported manual-integration rules, without inventing steps."""
    if depth >= 7 or len(s.text) >= 48:
        return
    kind = type(rule).__name__
    e, x = rule.integrand, rule.variable
    if kind == "AlternativeRule":
        for option in rule.alternatives:
            if not option.contains_dont_know():
                integral_rule(s, option, depth+1)
                return
        s.add("No complete elementary rule path was found for this part.")
        return
    if kind == "AddRule":
        s.add("Sum rule: integrate each term separately.", (itex(e,x)+"="+"+".join(itex(t.integrand,x) for t in rule.substeps), "Integrate the individual terms and add."))
        for sub in rule.substeps:
            integral_rule(s,sub,depth+1)
    elif kind == "ConstantTimesRule":
        s.add("Take the constant multiplier outside the integral.", (itex(e,x)+"="+sp.latex(rule.constant)+r"\,"+itex(rule.other,x), "Factor out "+str(rule.constant)))
        integral_rule(s,rule.substep,depth+1)
    elif kind == "URule":
        u = sp.Symbol("u")
        inner = rule.u_func
        s.add("Use substitution. Choose u and calculate du/dx.", ("u="+sp.latex(inner)+r",\quad \frac{du}{d"+sp.latex(x)+"}="+sp.latex(sp.diff(inner,x)), "u = "+str(inner)+", du/d"+str(x)+" = "+str(sp.diff(inner,x))))
        sub = rule.substep
        s.add("Rewrite the integral in terms of u.", (itex(sub.integrand.xreplace({rule.u_var:u}),u), str(sub.integrand.xreplace({rule.u_var:u}))))
        integral_rule(s,sub,depth+1)
        s.add("Substitute the original expression back for the substitution variable.")
    elif kind == "PartsRule":
        s.add("Integration by parts.", (r"\int u\,dv=uv-\int v\,du", "Integral u dv = uv - integral v du"))
        s.add("Choose u and dv, and differentiate u.", ("u="+sp.latex(rule.u)+r",\quad dv="+sp.latex(rule.dv)+r"\,d"+sp.latex(x)+r",\quad du="+sp.latex(sp.diff(rule.u,x))+r"\,d"+sp.latex(x), "u = "+str(rule.u)+", dv/dx = "+str(rule.dv)))
        integral_rule(s,rule.v_step,depth+1)
        v = rule.v_step.eval()
        s.add("Substitute v and du into the integration-by-parts identity.", (sp.latex(rule.u*v)+"-"+itex(v*sp.diff(rule.u,x),x), str(rule.u*v)+" minus the remaining integral."))
        integral_rule(s,rule.second_step,depth+1)
    elif kind == "RewriteRule":
        s.add("Rewrite the integrand into an equivalent, easier form.", (sp.latex(e)+"="+sp.latex(rule.rewritten), str(e)+" = "+str(rule.rewritten)))
        integral_rule(s,rule.substep,depth+1)
    elif kind == "PowerRule":
        t=sp.latex(x)
        s.add("Power rule of integration: increase the exponent by 1, then divide by the new exponent (n is not -1).", (r"\int "+t+r"^n\,d"+t+r"=\frac{"+t+r"^{n+1}}{n+1}", "Integral of variable^n = variable^(n+1)/(n+1)"))
    elif kind == "ReciprocalRule":
        s.add("Reciprocal rule: on real intervals excluding zero, the antiderivative of 1/u is ln|u|.")
        return
    elif kind == "ConstantRule":
        s.add("Integrate a constant by multiplying it by the integration variable.")
    elif kind in ("SinRule","CosRule","ExpRule","Sec2Rule","Csc2Rule","SecTanRule","CscCotRule","ArctanRule","ArcsinRule"):
        s.add("Apply the standard antiderivative formula for this elementary function.")
    else:
        s.add("Use the symbolic integration result for this part; a detailed elementary rule is not available.")
        return
    value = rule.eval()
    if value is not None and not value.has(sp.Integral):
        s.equation("The antiderivative for this part (constant omitted until the final line) is:",itex(e,x),value)


def detailed_solution(op, expr, x, result, lower=-10, upper=10):
    s = Steps()
    s.equation("Start with the given function.", "f(x)", expr)
    if op == "differentiate":
        if sp.count_ops(expr) <= 60:
            derivative_steps(s,expr,x)
        else:
            s.add("This expression is large; use the symbolic derivative without a complete rule breakdown.")
        s.add("Final derivative.", (r"f'(x)="+result["answer_latex"],"f'(x) = "+result["answer"]))
    elif op == "integrate":
        if sp.count_ops(expr) <= 25 and not result["answer_latex"].startswith(r"\int"):
            try:
                rule = integral_steps(expr,x)
                integral_rule(s,rule)
            except Exception:
                s.add("A complete manual integration path is not available. The symbolic answer is retained.")
        else:
            s.add("A complete manual integration path is not available for this expression.")
        s.add("Final antiderivative: include the arbitrary constant C. If an integral remains unevaluated, the engine did not find a closed form.", (itex(expr,x)+"="+result["answer_latex"], result["answer"]))
    elif op == "maxima_minima":
        derivative = sp.diff(expr,x)
        second = sp.diff(expr,x,2)
        if sp.count_ops(expr) <= 40:
            derivative_steps(s,expr,x)
        s.equation("Find the first derivative.",r"f'(x)",derivative)
        s.add("Set the first derivative equal to zero and solve for real stationary points.", (sp.latex(derivative)+"=0",str(derivative)+" = 0"))
        s.equation("Calculate the second derivative for classification.",r"f''(x)",second)
        points=result["answer"]
        if isinstance(points,list):
            for p in points[:10]:
                point=sp.sympify(p["x"],locals={"x":x})
                s.add("Evaluate the second derivative at this stationary point.", (r"f''\left("+p["x_latex"]+r"\right)="+sp.latex(sp.simplify(second.subs(x,point))), "Second derivative at x = "+p["x"]))
                s.add("Classification: "+p["type"]+". A positive second derivative indicates a minimum; a negative one indicates a maximum; zero is inconclusive.", (r"\left("+p["x_latex"]+","+p["y_latex"]+r"\right)", "Point: ("+p["x"]+", "+p["y"]+")"))
            if len(points)>10:
                s.add("Additional stationary points are listed in the final answer.")
        else:
            s.add(str(points))
        s.add("This stationary-point test does not check endpoints or nondifferentiable extrema.")
    elif op in ("domain","range_continuity"):
        answer=result["answer"]
        fields=result.get("answer_fields_latex",{})
        s.add("Start with real x; restrict values for which the function is not real or is undefined.")
        den=sp.denom(sp.together(expr))
        if den.has(x):
            s.add("The denominator must be nonzero.", (sp.latex(den)+r"\ne 0",str(den)+" != 0"))
        for part in sorted(expr.atoms(sp.Pow),key=str)[:8]:
            if part.exp.is_Rational and part.exp.q%2==0:
                relation=">" if part.exp<0 else r"\ge"
                s.add("An even root requires a nonnegative radicand (strictly positive if in a denominator).",(sp.latex(part.base)+relation+"0",str(part.base)+" must satisfy the real-root restriction."))
        for part in sorted(expr.atoms(sp.log),key=str)[:8]:
            s.add("A real logarithm requires a positive argument.", (sp.latex(part.args[0])+">0",str(part.args[0])+" > 0"))
        if fields.get("domain"):
            s.add("Combine restrictions and use symbolic continuous-domain analysis.", (r"D_f="+fields["domain"],answer["domain"]))
        else:
            s.add(str(answer["domain"]))
        s.add("Range: consider the real output values attained as x varies over the calculated domain.")
        if fields.get("range"):
            s.add("The symbolic range calculation gives:", (r"R_f="+fields["range"],answer["range"]))
        else:
            s.add(str(answer.get("range","Range unavailable.")))
        s.add(str(answer["continuity"]))
    elif op == "discontinuity":
        den=sp.denom(sp.together(expr))
        if den.has(x):
            s.add("Find where the denominator vanishes.", (sp.latex(den)+"=0",str(den)+" = 0"))
        s.add("Use symbolic singularity analysis to obtain candidates. These are not guaranteed to include every type of discontinuity.")
        if result.get("answer_latex"):
            s.add("Candidate singularities.", (result["answer_latex"],str(result["answer"])))
        else:
            s.add(str(result["answer"]))
    elif op == "graph":
        s.add("Choose the x-axis interval.", (r"["+sp.latex(lower)+","+sp.latex(upper)+"]",str(lower)+" to "+str(upper)))
        s.add("Generate 500 equally spaced x values using NumPy; evaluate the function at each point.")
        s.add("Ignore non-finite y values and display the sampled points using Plotly. Sampling can miss narrow features or singularities.")
    else:
        return
    s.apply(result)
