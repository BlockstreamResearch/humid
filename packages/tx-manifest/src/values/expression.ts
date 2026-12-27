import { integerOf } from "../chain/integers";
import { Refusal } from "../refusal";
import { REFERENCE_TEXT } from "./references";

const NAME_TOKEN = new RegExp(`^${REFERENCE_TEXT}`);

const SYMBOLS = new Set(["+", "-", "*", "/", "%", "(", ")", ","]);

type Token = { kind: "name" | "number" | "symbol"; text: string };

export type Resolve = (reference: string) => unknown;

export type NumberRange = { bits: bigint; hex: boolean; max: bigint; min: bigint };

const HEX = /^0x[0-9a-fA-F]+$/;

export class Expression {
	static readonly AMOUNT: NumberRange = {
		bits: 64n,
		hex: false,
		max: 2n ** 63n - 1n,
		min: -(2n ** 63n),
	};

	static readonly SCALAR: NumberRange = {
		bits: 256n,
		hex: true,
		max: 2n ** 256n - 1n,
		min: -(2n ** 256n - 1n),
	};

	readonly #range: NumberRange;
	readonly #resolve: Resolve;
	readonly #tokens: Token[];
	#at = 0;

	private constructor(tokens: Token[], resolve: Resolve, range: NumberRange) {
		this.#range = range;
		this.#tokens = tokens;
		this.#resolve = resolve;
	}

	static computes(text: string): boolean {
		return [...text].some((character) => SYMBOLS.has(character));
	}

	static evaluate(text: string, resolve: Resolve, range = Expression.AMOUNT): bigint {
		const tokens = tokenise(text, range);

		if (!tokens) {
			throw unreadable(text);
		}

		const expression = new Expression(tokens, resolve, range);
		const value = Refusal.amend(
			() => expression.#sum(),
			(reason) => `${reason} The expression was "${text}".`,
		);

		if (expression.#at !== tokens.length) {
			throw unreadable(text);
		}

		return value;
	}

	#peek(): Token | undefined {
		return this.#tokens[this.#at];
	}

	#eat(text: string): boolean {
		if (this.#peek()?.text !== text) {
			return false;
		}

		this.#at += 1;

		return true;
	}

	#expect(text: string, reason: string): void {
		if (!this.#eat(text)) {
			throw new Refusal(reason);
		}
	}

	#sum(): bigint {
		let left = this.#product();

		for (;;) {
			const operator = this.#peek()?.text;

			if (operator !== "+" && operator !== "-") {
				return left;
			}

			this.#at += 1;

			const right = this.#product();

			left = this.#bounded(operator === "+" ? left + right : left - right);
		}
	}

	#product(): bigint {
		let left = this.#unary();

		for (;;) {
			const operator = this.#peek()?.text;

			if (operator !== "*" && operator !== "/" && operator !== "%") {
				return left;
			}

			this.#at += 1;

			const right = this.#unary();

			if (operator !== "*" && right === 0n) {
				throw new Refusal("This amount divides by zero, and no value is the right answer to that.");
			}

			left = this.#bounded(
				operator === "*" ? left * right : operator === "/" ? left / right : left % right,
			);
		}
	}

	#unary(): bigint {
		return this.#eat("-") ? this.#bounded(-this.#unary()) : this.#term();
	}

	#term(): bigint {
		const token = this.#peek();

		if (!token) {
			throw new Refusal("This amount ends where a value was expected.");
		}

		this.#at += 1;

		if (token.text === "(") {
			const inner = this.#sum();

			this.#expect(")", "This amount opens a bracket it never closes.");

			return inner;
		}

		if (token.kind === "number") {
			return this.#bounded(BigInt(token.text));
		}

		if (token.kind !== "name") {
			throw new Refusal(`This amount uses "${token.text}", which is not a value.`);
		}

		return this.#peek()?.text === "(" ? this.#call(token.text) : this.#named(token.text);
	}

	#call(name: string): bigint {
		if (name !== "pow") {
			throw new Refusal(`This amount calls "${name}", which this runtime does not have.`);
		}

		this.#at += 1;

		const base = this.#sum();

		this.#expect(",", "pow takes a base and an exponent.");

		const exponent = this.#sum();

		this.#expect(")", "This amount opens a bracket it never closes.");

		if (exponent < 0n) {
			throw new Refusal("pow was given a negative exponent, which has no whole answer.");
		}

		if (exponent >= this.#range.bits) {
			throw new Refusal(`pow was given an exponent beyond the ${this.#range.bits}-bit range.`);
		}

		return this.#bounded(base ** exponent);
	}

	#named(text: string): bigint {
		const found = this.#resolve(text);
		const count =
			this.#range.hex && typeof found === "string" && HEX.test(found.trim())
				? BigInt(found.trim())
				: integerOf(found);

		if (count === undefined) {
			throw new Refusal(`"${text}" is not a number, so it cannot be part of an amount.`);
		}

		return this.#bounded(count);
	}

	#bounded(value: bigint): bigint {
		if (value > this.#range.max || value < this.#range.min) {
			throw new Refusal(
				`This amount leaves the ${this.#range.bits}-bit range these numbers are held in.`,
			);
		}

		return value;
	}
}

function tokenise(text: string, range: NumberRange): Token[] | undefined {
	const tokens: Token[] = [];
	let at = 0;

	while (at < text.length) {
		const character = text[at] ?? "";

		if (/\s/.test(character)) {
			at += 1;

			continue;
		}

		if (SYMBOLS.has(character)) {
			tokens.push({ kind: "symbol", text: character });
			at += 1;

			continue;
		}

		const name = NAME_TOKEN.exec(text.slice(at));

		if (name) {
			tokens.push({ kind: "name", text: name[0] });
			at += name[0].length;

			continue;
		}

		const number = (range.hex ? /^0x[0-9a-fA-F]+|^\d+/ : /^\d+/).exec(text.slice(at));

		if (number) {
			tokens.push({ kind: "number", text: number[0] });
			at += number[0].length;

			continue;
		}

		return undefined;
	}

	return tokens.length > 0 ? tokens : undefined;
}

function unreadable(text: string): Refusal {
	return new Refusal(`"${text}" is not an expression this runtime reads.`);
}
