import re

with open('/home/v22b/bootstrap/src/tools/plugins/knowledge_embeddings.ts', 'r') as f:
    content = f.read()

# Fix the undefined error
old = 'dimension: embeddings.size > 0 ? embeddings.values().next().value.length : DEFAULT_DIMENSION,'
new = 'dimension: embeddings.size > 0 ? (embeddings.values().next().value?.length || DEFAULT_DIMENSION) : DEFAULT_DIMENSION,'
content = content.replace(old, new)

with open('/home/v22b/bootstrap/src/tools/plugins/knowledge_embeddings.ts', 'w') as f:
    f.write(content)

print("Fixed!")
