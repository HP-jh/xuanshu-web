# 玄枢 0.9.2-web（公开镜像）

发布日期：2026-11-29

## 认知计分：从年龄锚点到误差模型

- 年龄曲线从线性插值改为 Fritsch–Carlson PCHIP 单调三次插值；`ageNorms()` 新增 `sdByDim`，Gf/Gv/WM/Gs 各用各的同龄 SD。
- 数字广度改用逐试次 logistic 50% 通过阈限（固定斜率 0.55、弱先验），输出 `fwdSpan/backSpan` 与 `se`；不再只看最长通过位数。
- 2048 的 `rtCv` 改为 `1.4826×MAD/median` 稳健变异；决策时间取对数后锚定；Gv 纳入 `scorePerMove` 与 `emptyRatio`。
- 矩阵给 90% Wilson 区间、`seAcc` 与可靠性估计（8 题按题间平均相关 .20 估 α≈.67）；速度修正改用中位秒。
- 复合分按 `SE_g=sqrt(sum w_j^2 SEM_j^2)` 给 90% 模型内区间；旧版固定 ±10 展示框删除。
- 7 岁以下标记 `eligible=false`，四维与总指数置空，只记录过程。

## 质量标志

`short2048`、`tooFast`、`unstable`、`shortSpan`、`shortMatrix`、`chance`、`retest`；不扣分，只在结果页提示可信度。

## 许可变更

- 代码从 MIT 改为 **AGPL-3.0-only**：商用、修改、分发可以，但分发修改版或用网络服务提供修改版时，必须公开对应源码。
- 闭源商业产品 / 闭源 SaaS / 私有化交付需另行取得书面商业授权（`LICENSE-COMMERCIAL.md`）。
- 条文与古籍数据不在代码许可范围内，见 `NOTICE`。

## 验证

- 引擎 750 / 0，进阶 614 / 0，交叉 102 / 0，认知 61 / 0，UI 106 / 0。
- 构建 22 文件 / 438,620B（`index.html` 40,844B）。
- 附件 `xuanshu-web-0.9.2.zip` 165,693B，22 条目，SHA-256 `438FF261D6F0D0A276A695DA3ABF6DF1F3F3BB80B43344AB332F42F45EAA0637`。

## 说明

年龄锚点是发展曲线的近似，不是实测常模；8 题矩阵的可靠性上限未改变。结果不用于升学、医疗或正式评估。
