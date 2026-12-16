.PHONY: all data test build
.NOTPARALLEL:
all: data test build

data:
	python3 -B -m prep.build_json

test:
	python3 -B -m unittest discover -s prep/tests
	cd app && npm test

build:
	cd app && npm run build
