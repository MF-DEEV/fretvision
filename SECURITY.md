# Security

Please don't describe a vulnerability in a public issue. Use "Report a vulnerability" in the repository's Security tab, and say how to reproduce the problem and what someone could do with it.

fretvision runs in your browser. Camera frames and sound never leave it, and there is no backend. The Vite dev server is meant for your own machine: it reads the song files in `songs/`, and the labelling tool writes training labels to `ml/data` through it, so don't expose it to a network you don't trust.
