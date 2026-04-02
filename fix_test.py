import re

with open('/home/v22b/bootstrap/src/tools/plugins/knowledge_embeddings.test.ts', 'r') as f:
    content = f.read()

# Fix the type access
content = content.replace(
    'const params = knowledgeEmbeddingsPlugin.definition.function.parameters;',
    'const params = knowledgeEmbeddingsPlugin.definition.function.parameters as { type: string; properties: Record<string, unknown> };'
)

with open('/home/v22b/bootstrap/src/tools/plugins/knowledge_embeddings.test.ts', 'w') as f:
    f.write(content)

print("Fixed test!")
