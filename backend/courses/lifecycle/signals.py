"""课程模型信号注册入口。

课程删除的 Neo4j / GraphRAG 外部资产清理由 ``Course.delete()`` 前置执行，
避免在 Django delete collector 的内部事务中抛错后污染事务状态。
"""
