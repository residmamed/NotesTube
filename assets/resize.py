import sys
import os

try:
    from PIL import Image
except ImportError:
    import subprocess
    print("Installing Pillow...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "Pillow"])
    from PIL import Image

def resize_icon(input_path, output_dir):
    if not os.path.exists(output_dir):
        os.makedirs(output_dir)
        
    sizes = [16, 48, 128]
    try:
        with Image.open(input_path) as img:
            # Ensure image is square and RGBA
            img = img.convert("RGBA")
            for size in sizes:
                resized_img = img.resize((size, size), Image.Resampling.LANCZOS)
                output_path = os.path.join(output_dir, f"icon{size}.png")
                resized_img.save(output_path, "PNG")
                print(f"Saved {output_path}")
        return True
    except Exception as e:
        print(f"Error: {e}")
        return False

if __name__ == "__main__":
    if len(sys.argv) > 1:
        input_file = sys.argv[1]
    else:
        input_file = "assets/logo.png"
        
    if not os.path.exists(input_file):
        print(f"Error: Could not find {input_file}. Please save the logo there first.")
        sys.exit(1)
        
    resize_icon(input_file, "assets")
