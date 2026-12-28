import type { AccountGroupRecord } from "../model/account-group";
import type { AccountModelState } from "../model/account-model";
import type { AccountGroupId } from "../model/identifiers";

/** The first group is the one a dapp's request runs on when the request names no account. */
export function listAuthorizedAccountGroups(
	accountModel: AccountModelState,
	accountGroupIds: readonly string[],
): AccountGroupRecord[] {
	const isSelected = (group: AccountGroupRecord) =>
		group.id === accountModel.selectedAccountGroupId;

	return accountGroupIds
		.map((id) => accountModel.accountGroups[id as AccountGroupId])
		.filter((group): group is AccountGroupRecord => Boolean(group))
		.toSorted(
			(left, right) =>
				Number(isSelected(right)) - Number(isSelected(left)) ||
				(left.groupIndex ?? 0) - (right.groupIndex ?? 0),
		);
}
