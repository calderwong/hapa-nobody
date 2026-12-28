// Bounded, single-picture helper for macOS. No paths, network, database,
// window, recognition model or persistent image state. The input is a local
// raster on stdin. Return one line of observations and a small RGBA preview.
#import <Foundation/Foundation.h>
#import <Vision/Vision.h>
#import <ImageIO/ImageIO.h>
#import <CoreGraphics/CoreGraphics.h>

static NSArray *points(VNFaceLandmarkRegion2D *region, CGSize size) {
    NSMutableArray *result = [NSMutableArray array];
    const CGPoint *coords = [region pointsInImageOfSize:size];
    if (!coords) return result;
    for (NSUInteger i=0; i<region.pointCount; i++)
        [result addObject:@[@(coords[i].x),@(size.height-coords[i].y)]];
    return result;
}

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc!=2 || (strcmp(argv[1],"front") && strcmp(argv[1],"preview"))) return 2;
    NSData *input = [[NSFileHandle fileHandleWithStandardInput] readDataOfLength:8388609];
    if (!input.length || input.length>8388608) return 3;
    CGImageSourceRef src=CGImageSourceCreateWithData((__bridge CFDataRef)input,NULL);
    if (!src) return 4;
    NSDictionary *opts=@{(__bridge NSString*)kCGImageSourceCreateThumbnailFromImageAlways:@YES,
        (__bridge NSString*)kCGImageSourceCreateThumbnailWithTransform:@YES,
        (__bridge NSString*)kCGImageSourceThumbnailMaxPixelSize:@800};
    CGImageRef image=CGImageSourceCreateThumbnailAtIndex(src,0,(__bridge CFDictionaryRef)opts);
    CFRelease(src);
    if (!image) return 5;
    const size_t w=CGImageGetWidth(image), h=CGImageGetHeight(image);
    if (!w || !h || w>800 || h>800) return 6;
    CGSize size=CGSizeMake(w,h);
    NSMutableDictionary *out=[@{@"width":@(w),@"height":@(h)} mutableCopy];
    if (!strcmp(argv[1],"front")) {
        VNDetectFaceLandmarksRequest *req=[VNDetectFaceLandmarksRequest new];
        req.preferBackgroundProcessing=YES;
        VNImageRequestHandler *handler=[[VNImageRequestHandler alloc] initWithCGImage:image options:@{}];
        NSError *error=nil;
        if (![handler performRequests:@[req] error:&error]) return 7;
        out[@"count"]=@(req.results.count);
        if (req.results.count==1) {
            VNFaceObservation *face=req.results.firstObject;
            VNFaceLandmarks2D *l=face.landmarks;
            out[@"face"]=@{@"confidence":@(face.confidence),@"yaw":face.yaw?:[NSNull null],
              @"roll":face.roll?:[NSNull null],@"width":@(face.boundingBox.size.width*w),
              @"leftPupil":points(l.leftPupil,size), @"rightPupil":points(l.rightPupil,size),
              @"leftEye":points(l.leftEye,size),@"rightEye":points(l.rightEye,size),
              @"nose":points(l.nose,size),@"lips":points(l.outerLips,size),@"edge":points(l.faceContour,size)};
        }
    }
    NSData *description=[NSJSONSerialization dataWithJSONObject:out options:0 error:nil];
    if (!description || description.length>65536) return 8;
    NSMutableData *pixels=[NSMutableData dataWithLength:w*h*4];
    CGColorSpaceRef cs=CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef context=CGBitmapContextCreate(pixels.mutableBytes,w,h,8,w*4,cs,kCGImageAlphaPremultipliedLast|kCGBitmapByteOrder32Big);
    CGColorSpaceRelease(cs);
    if (!context) return 9;
    CGContextSetRGBFillColor(context,.08,.10,.14,1);
    CGContextFillRect(context,CGRectMake(0,0,w,h));
    CGContextDrawImage(context,CGRectMake(0,0,w,h),image);
    CGImageRelease(image);
    CGContextRelease(context);
    fwrite(description.bytes,1,description.length,stdout);
    fputc('\n',stdout);
    fwrite(pixels.bytes,1,pixels.length,stdout);
    return ferror(stdout) ? 10 : 0;
  }
}
