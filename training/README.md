# How his own brain is made

Jarvis has two brains. The big one is Claude, ChatGPT or Muse: it talks, thinks and handles long jobs. The small one in this folder is his own. It is a neural network with 22 million connections that runs on your computer, understands simple requests by their meaning and answers in a few hundredths of a second. When it is not sure, it stays quiet and the big brain gets the sentence.

It starts from [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), which already knows English, and learns three things here:

1. what a sentence asks for (36 kinds, one of them is "leave this to the big brain"),
2. which words in it are names, numbers, times and places,
3. to keep its sense of which sentences mean the same. That is how he recognises a phrase you taught him when you say it a little differently.

| File | What it does |
| --- | --- |
| `lessons.py` | Writes about 51,000 practice sentences, and mixes in real ones from Amazon's MASSIVE as examples of what to leave alone |
| `train.py` | Trains the network. No graphics card needed |
| `pack.py` | Shrinks it to a quarter and puts it in `app/assets/brain` |
| `basics.py`, `basics.js` | Turns about 2,100 general sentences into numbers (`app/assets/brain/basics.bin`), so he forgets nothing when he trains on your words. Run both again whenever `brain.onnx` changes |
| `exam.txt`, `exam.js` | 241 sentences written by hand that it has never practised. The half called `final` is only for the last check, never for improving anything |

## How good it is

On the `final` half, the first time it saw it: 72 of 81 orders understood, all 34 names and numbers right, one wrong action in 121 sentences ("Move the logo to the left" moved the window, since corrected). What it is unsure about goes to the big brain, so that costs time, not mistakes. Of 1,307 real sentences from MASSIVE that belong to the big brain it took 13, nearly all of them simple after all, such as "check Gmail". One sentence takes about 11 thousandths of a second on a server processor.

## Do it yourself

You need Python 3.11 or newer, about 2 GB of memory and half an hour on four processor cores.

```sh
pip install jax optax onnx onnxruntime numpy
# MiniLM as ONNX with its vocab.txt in base/, and MASSIVE 1.0 (en-US.jsonl) in data/
python training/train.py base data/en-US.jsonl work
python training/pack.py base work app/assets/brain
node training/exam.js practice data/en-US.jsonl
```

To teach him a new kind of request, add its name to `INTENTS` in `lessons.py`, write a few patterns for it, say what to do in `app/mind/plan.js`, and train again.

## Night school

What he learns from you is not in here. It stays on your own computer: phrases in `learned.json`, the sentences he trains with in `lessons.json`, and what training made of them in `training.json`.

`app/mind/school.js` puts one more layer on top of the finished network, 13,860 numbers that belong to one owner. It learns from what you said and what turned out to be right: something simple that Claude or ChatGPT did for you, or a correction from you. It never learns to write text or code. It only gets better at the 36 kinds of request.

- Every sentence of yours is judged by a version that has not practised it. From that he also picks how sure he must be.
- The layer only counts near things you really said. Everywhere else he stays as he was.
- It can make him more careful about closing, locking, restarting and shutting down, never bolder.
- It is kept only if he got better, made no extra mistakes and still knows the basics.

Tried on 141 sentences by made-up owners, about a sixth of them Italian, in six runs that practised 32 each: of the 231 sentences he had not practised he understood 186 instead of 156, with 4 wrong actions before and 4 after. Of 903 real sentences from MASSIVE that belong to the big brain he took 10 to 12 by mistake, instead of 10. Ways of asking in English work best. Italian works for some things only, because the network underneath only knows English.
