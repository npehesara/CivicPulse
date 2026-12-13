import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../../core/constants/app_colors.dart';
import '../../../../core/services/backend_warmup_service.dart';
import '../../../../core/services/registration_deep_link_service.dart';
import '../../../../core/widgets/civic_logo.dart';
import '../../../authentication/presentation/controllers/auth_controller.dart';
import '../../../authentication/presentation/screens/login_screen.dart';
import '../../../authentication/presentation/screens/register_screen.dart';
import '../../../home/presentation/screens/home_screen.dart';

class SplashScreen extends StatefulWidget {
  final Future<Uri?> Function()? getInitialDeepLink;

  const SplashScreen({super.key, this.getInitialDeepLink});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> {
  static bool _handledInitialRegistrationLink = false;
  @override
  void initState() {
    super.initState();
    BackendWarmupService().warmUp();
    _checkAuth();
  }

  Future<void> _checkAuth() async {
    await Future.delayed(const Duration(milliseconds: 600));

    if (!mounted) return;

    final authController = context.read<AuthController>();
    await authController.checkAuthStatus();

    if (!mounted) return;

    if (authController.isAuthenticated) {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const HomeScreen()),
      );
    } else {
      final initialUri = widget.getInitialDeepLink != null
          ? await widget.getInitialDeepLink!()
          : await RegistrationDeepLinkService().getInitialLink();

      if (!mounted) return;

      final navigator = Navigator.of(context);
      navigator.pushReplacement(
        MaterialPageRoute(builder: (_) => const LoginScreen()),
      );

      if (!_handledInitialRegistrationLink &&
          RegistrationDeepLinkService.isRegistrationCompleteUri(initialUri)) {
        _handledInitialRegistrationLink = true;
        navigator.push(
          MaterialPageRoute(
            builder: (_) => const RegisterScreen(initialStep: 4),
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      backgroundColor: AppColors.background,
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            CivicLogo(size: 64, showText: true, showTagline: true),
            SizedBox(height: 36),
            SizedBox(
              width: 24,
              height: 24,
              child: CircularProgressIndicator(
                strokeWidth: 2.2,
                valueColor: AlwaysStoppedAnimation<Color>(AppColors.primary),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
