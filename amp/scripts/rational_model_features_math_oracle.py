"""Independent exact checks of public cost and concentration problems."""
import copy
import math
import re
from fractions import Fraction as Q
from model_features_oracle_helpers import check_figure, close, graph_of, plain, require, review, run_cases, unique_answer, value

SUPPORTED = frozenset({'rational-model-features'})
CHOICE_REVIEW = SUPPORTED


def solve(public):
    prompt = plain(public['prompt'])
    options = public['response']['options']
    sketch = public['response']['kind'] == 'figure-choice'
    cost_context = prompt.startswith('A club')
    if sketch:
        truths, windows = [], []
        if cost_context:
            c = Q(re.search(r'levels off toward (\d+) dollars', prompt)[1])
        else:
            peak, time = map(Q, re.search(r'peak of (\d+) mg/L at (\d+) hour', prompt).groups())
        for o in options:
            g = graph_of(o['scene'])
            windows.append((g['x'], g['y'], g['tick'], g['axisNames']))
            fn = g['curves'][0]['fn']
            if cost_context:
                # A positive fixed share divided by n, added to c, must fall
                # toward c from above. Derive the limit from coefficients.
                correct = fn['f']=='rational' and len(fn['num'])==2 and len(fn['den'])==2
                if correct:
                    u0,u1 = map(lambda x: Q(str(x)), fn['num'])
                    v0,v1 = map(lambda x: Q(str(x)), fn['den'])
                    correct = v1 != 0 and u1/v1 == c and u1*v0-u0*v1 < 0
                    correct = correct and all(value(fn,x)>c for x in [1,10,40,240,100000])
                truths.append(correct)
            else:
                expected = lambda t: 2*peak*time*t/(t*t+time*time)
                truths.append(all(close(value(fn,t),expected(t)) for t in [0,time/2,time,2*time,4*time]))
        require(all(w==windows[0] for w in windows), 'Unequal graph option scales')
        return unique_answer(public,truths)
    if cost_context:
        fixed,c = map(Q,re.search(r'pays (\d+) dollars for a hall plus (\d+) dollars per guest',prompt).groups())
        average = lambda count: c+fixed/count
        xs = [Q(x) for x in [10,20,40,60,120,240] if (100*fixed/x).denominator==1]
        check_figure(public,average,xs)
        truths = []
        for o in options:
            label = plain(o['label'])
            if 'What does the point' in prompt:
                count,y = map(Q,re.search(r'point \(([\d.]+) ([\d.]+)\)',prompt).groups())
                if 'average cost is' in label:
                    x,z = map(Q,re.search(r'With ([\d.]+) guests the average cost is ([\d.]+)',label).groups())
                    truths.append(x==count and z==y and average(x)==z)
                elif 'total cost' in label:
                    x,z = map(Q,re.search(r'With ([\d.]+) guests the total cost is ([\d.]+)',label).groups())
                    truths.append(fixed+c*x==z)
                elif 'Each new guest' in label:
                    rate = Q(re.search(r'by ([\d.]+) dollars',label)[1])
                    truths.append(average(count)-average(count+1)==rate and average(count+1)-average(count+2)==rate)
                else:
                    raise ValueError('Unknown point statement')
            elif 'grows without bound' in prompt:
                if 'falls toward' in label:
                    limit = Q(re.search(r'toward (\d+) dollars',label)[1])
                    truths.append(limit==c and ('stays above' not in label or fixed>0))
                elif 'levels off at' in label:
                    truths.append(Q(re.search(r'at (\d+) dollars',label)[1])==c)
                elif 'It reaches' in label:
                    limit,count = map(Q,re.search(r'reaches (\d+) dollars.*?are (\d+) guests',label).groups())
                    truths.append(average(count)==limit)
                else:
                    raise ValueError('Unknown cost limit statement')
            else:
                raise ValueError('Unknown cost question')
    else:
        a,b = map(Q,re.search(r'\\frac\{(\d+)t\}\{t\^2 \+ (\d+)\}',prompt).groups())
        time = Q(math.isqrt(b.numerator))
        require(time*time==b,'Peak time must be exact')
        concentration = lambda t: a*t/(t*t+b)
        peak = concentration(time)
        # The numerator of the quotient derivative is a*b - a*t².
        require(a*b-a*time*time==0 and a*b-a*(time/2)**2>0 and a*b-a*(2*time)**2<0,'Peak derivative')
        check_figure(public,concentration,[x*time for x in [Q(0),Q(1,2),Q(1),Q(2),Q(3),Q(4)]])
        truths=[]
        for o in options:
            label=plain(o['label'])
            if 'highest point' in prompt:
                if 'is greatest' in label:
                    y,t=map(Q,re.search(r'greatest (\d+) mg/L (\d+) hour',label).groups())
                    truths.append(t==time and y==peak)
                elif 'stays at' in label:
                    y,t=map(Q,re.search(r'at (\d+) mg/L after (\d+) hour',label).groups())
                    truths.append(concentration(t)==y and concentration(t+1)==y)
                elif 'is 0 mg/L' in label:
                    t=Q(re.search(r'after (\d+) hour',label)[1])
                    truths.append(concentration(t)==0)
                else:
                    raise ValueError('Unknown maximum statement')
            elif 'all times when concentration increases' in prompt:
                interval=re.fullmatch(r'0 < ([tC]) < (\d+) (?:hours|mg/L)',label)
                if interval:
                    truths.append(interval[1]=='t' and Q(interval[2])==time)
                else:
                    require(re.fullmatch(r't > \d+ hours',label) is not None,'Unknown increasing interval')
                    truths.append(False)
            elif 'grows without bound' in prompt:
                if label=='It gets closer and closer to 0 mg/L but stays above 0 mg/L.':
                    truths.append(a>0 and b>0)  # Degree two denominator outgrows degree one numerator.
                elif label=='It reaches 0 mg/L at the last time shown.':
                    truths.append(False)  # Positive numerator and denominator for every t > 0.
                elif 'levels off at' in label:
                    truths.append(Q(re.search(r'at (\d+) mg/L',label)[1])==0)
                elif 'keeps rising' in label:
                    truths.append(concentration(4*time)>concentration(2*time))
                else:
                    raise ValueError('Unknown dose limit statement')
            else:
                raise ValueError('Unknown dose question')
    return unique_answer(public,truths)


def review_problem(problem):
    return review(problem,solve)


def self_test():
    def graph(num,den):
        return {'elements':[{'type':'graph','axisNames':['Guests','Dollars/guest'],'x':[0,260],'y':[0,40],'tick':[40,5], 'curves':[{'fn':{'f':'rational','num':num,'den':den}}]}]}
    pub={'templateId':next(iter(SUPPORTED)),'prompt':'A club average falls, then levels off toward 5 dollars per guest.', 'response':{'kind':'figure-choice','options':[
        {'id':'a','label':'Falls toward five','scene':graph([180,5],[0,1])},
        {'id':'b','label':'Falls toward zero','scene':graph([180],[0,1])},
        {'id':'c','label':'Rises toward five','scene':graph([0,5],[36,1])},
        {'id':'d','label':'Falls toward six','scene':graph([180,6],[0,1])}]}}
    require(solve(pub)=='a','Cost limit fixture')
    bad=copy.deepcopy(pub)
    bad['response']['options'][3]['scene']=copy.deepcopy(bad['response']['options'][0]['scene'])
    try:
        solve(bad)
    except ValueError:
        return {'fixtures':1,'duplicateCorrectRejected':True}
    raise AssertionError('Duplicate correct graph accepted')


if __name__=='__main__':
    run_cases(solve,review_problem,self_test)
