# Тестові зображення для t16_body.js: python3 mk_photos.py (у теці /home/claude/tests)
from PIL import Image, ImageDraw
for c, n in [((120, 90, 70), 'photo1.jpg'), ((70, 90, 120), 'photo2.jpg')]:
    im = Image.new('RGB', (3024, 4032), c); d = ImageDraw.Draw(im); d.ellipse((900, 800, 2100, 3200), fill=(200, 180, 160)); im.save(n, quality=85)
Image.new('RGB', (1080, 1440), (90, 120, 90)).save('pidkhid-foto-2026-11-01-front.jpg', quality=80)
