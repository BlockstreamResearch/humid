import { expect, test } from "bun:test";

import { AccountRegistry } from "@/core/accounts/application/account-registry/AccountRegistry";

import { createLiquidAccountRegistry } from "../accounts/createLiquidAccountRegistry";
import { scopedAccountIdentifier } from "../domain/scopedAccountIdentifier";
import { buildLiquidDappAccountScope } from "./dappAccountScope";

const CHAIN = "bip122:a771da8e52ee6ad581ed1e9a99825e5b";
const DWID = "b781-7bc7-db64-c3de-3937-7eb7-c9ab-f799";
const GLOBAL = `${CHAIN}:${DWID}`;
const ORIGIN = "https://app.example";

function accountScope() {
	const { accountModel: root } = new AccountRegistry().createLocalRootAccountModel();
	const { accountModel } = createLiquidAccountRegistry().ensureDescriptorWalletAccount({
		accountModel: root,
		chainId: CHAIN,
		context: {
			dwid: DWID,
			policyAssetId: `${CHAIN}/elip144:${"00".repeat(32)}`,
			rawPolicyAssetId: "00".repeat(32),
		},
	});

	return buildLiquidDappAccountScope({
		accountGroupIds: Object.keys(accountModel.accountGroups),
		accountModel,
		chainId: CHAIN,
		origin: ORIGIN,
	});
}

test("a dapp names an account by the identifier scoped to its origin, never by the global one", () => {
	const scope = accountScope();

	expect(scope.resolve(scopedAccountIdentifier(GLOBAL, ORIGIN))).toEqual(scope.default);
	expect(scope.resolve(GLOBAL)).toBeNull();
	expect(scope.resolve(scopedAccountIdentifier(GLOBAL, "https://other.example"))).toBeNull();
});
