/** 以后每个小游戏在这里登记：id、标题、入口 */
export const activities = [
  {
    id: "lobby",
    title: "等候大厅",
    description: "主持分配编号与分组，手机端等候开场。",
  },
];

export function getActivity(id) {
  return activities.find((item) => item.id === id) || activities[0];
}
