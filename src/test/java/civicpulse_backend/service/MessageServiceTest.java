package civicpulse_backend.service;

import civicpulse_backend.dto.message.ConversationResponse;
import civicpulse_backend.dto.message.CreateConversationRequest;
import civicpulse_backend.dto.message.MessageResponse;
import civicpulse_backend.dto.message.SendMessageRequest;
import civicpulse_backend.entity.*;
import civicpulse_backend.exception.UnauthorizedOperationException;
import civicpulse_backend.repository.ConversationParticipantRepository;
import civicpulse_backend.repository.ConversationRepository;
import civicpulse_backend.repository.MessageRepository;
import civicpulse_backend.repository.UserRepository;
import civicpulse_backend.security.SecurityUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MessageServiceTest {

    @Mock
    private ConversationRepository conversationRepository;
    @Mock
    private ConversationParticipantRepository participantRepository;
    @Mock
    private MessageRepository messageRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private NotificationService notificationService;
    @Mock
    private SecurityUtils securityUtils;

    @InjectMocks
    private MessageService messageService;

    private User alice;
    private User bob;
    private User eve;
    private Conversation conversation;

    @BeforeEach
    void setUp() {
        alice = new User("Alice", "alice@example.com", "hash", null, Role.CITIZEN, AccountStatus.ACTIVE);
        alice.setUserId(1L);

        bob = new User("Bob", "bob@example.com", "hash", null, Role.CITIZEN, AccountStatus.ACTIVE);
        bob.setUserId(2L);

        eve = new User("Eve", "eve@example.com", "hash", null, Role.CITIZEN, AccountStatus.ACTIVE);
        eve.setUserId(3L);

        conversation = new Conversation();
        conversation.setConversationId(100L);
        conversation.setCreatedAt(LocalDateTime.now());
        conversation.setUpdatedAt(LocalDateTime.now());
    }

    @Test
    void shouldCreateConversationAndRejectSelfMessaging() {
        when(securityUtils.getCurrentUser()).thenReturn(alice);

        CreateConversationRequest selfRequest = new CreateConversationRequest();
        selfRequest.setRecipientUserId(1L);
        assertThrows(IllegalArgumentException.class, () -> messageService.createOrGetConversation(selfRequest));

        CreateConversationRequest validRequest = new CreateConversationRequest();
        validRequest.setRecipientUserId(2L);
        when(userRepository.findById(2L)).thenReturn(Optional.of(bob));
        when(conversationRepository.findDirectConversationBetween(1L, 2L)).thenReturn(Optional.empty());
        when(conversationRepository.save(any(Conversation.class))).thenReturn(conversation);
        when(messageRepository.countUnreadMessagesForUser(100L, 1L)).thenReturn(0L);

        ConversationResponse response = messageService.createOrGetConversation(validRequest);
        assertNotNull(response);
        assertEquals(100L, response.getConversationId());
    }

    @Test
    void shouldSendMessageUsingAuthenticatedPrincipalAndBlockNonParticipant() {
        SendMessageRequest req = new SendMessageRequest();
        req.setContent("Hello Bob!");

        // Non-participant Eve must be blocked
        when(securityUtils.getCurrentUser()).thenReturn(eve);
        when(conversationRepository.findById(100L)).thenReturn(Optional.of(conversation));
        when(participantRepository.existsByConversation_ConversationIdAndUser_UserId(100L, 3L)).thenReturn(false);

        assertThrows(UnauthorizedOperationException.class, () -> messageService.sendMessage(100L, req));
        assertThrows(UnauthorizedOperationException.class, () -> messageService.getConversationMessages(100L));

        // Participant Alice sends message
        when(securityUtils.getCurrentUser()).thenReturn(alice);
        when(participantRepository.existsByConversation_ConversationIdAndUser_UserId(100L, 1L)).thenReturn(true);
        when(participantRepository.findByConversation_ConversationId(100L))
                .thenReturn(List.of(
                        new ConversationParticipant(conversation, alice),
                        new ConversationParticipant(conversation, bob)
                ));
        when(messageRepository.save(any(Message.class))).thenAnswer(inv -> {
            Message m = inv.getArgument(0);
            m.setMessageId(500L);
            return m;
        });

        MessageResponse sent = messageService.sendMessage(100L, req);
        assertEquals(1L, sent.getSenderId());
        assertEquals("Hello Bob!", sent.getContent());
        assertTrue(Boolean.TRUE.equals(sent.getIsMine()));
    }
}
